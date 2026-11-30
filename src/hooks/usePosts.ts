import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { buildCommentTree } from '../lib/commentTree'
import { uploadCommunityMedia } from '../lib/communityMedia'
import { isBlockedText, MODERATION_MESSAGE } from '../lib/moderation'
import type {
  Comment,
  CreateCommentResult,
  CreatePostResult,
  Post,
  ToggleReactionResult,
} from '../types/post'

// Select de sempre (schema anterior ao Meu Jardim) — continua
// funcionando sozinho mesmo que a migration do Jardim nunca tenha
// rodado neste banco.
const POST_SELECT_BASE =
  'id,community_id,circle_id,author_id,content,image_url,created_at,post_type,question_id,title,engagement_command_id,cta_nav,cta_label,author:profiles(id,full_name,avatar_url)'

// Meu Jardim — garden_daily_post/garden_share são embeds 1:1 (FK com
// UNIQUE em post_id) só preenchidos quando post_type casa; ausentes em
// todos os outros tipos de post (sem custo, sem mudança para o resto
// do Feed/Home/SavedItems) quando as tabelas existem.
const POST_SELECT_GARDEN =
  POST_SELECT_BASE +
  ',garden_daily_post:garden_daily_posts(id,challenge_id,challenge_day_id,message,challenge:garden_challenges(title),challenge_day:garden_challenge_days(day_number,title,icon,instructions)),' +
  'garden_share:garden_shares(id,challenge_id,challenge_day_id,challenge_title,day_number,day_title,days_completed,total_days,color_one,color_two)'

// Enquanto a migration 20261018120000_garden_meu_jardim.sql não for
// aplicada, garden_daily_posts/garden_shares não existem e o embed
// acima falha — não com "coluna inexistente" (42703, caso de
// useAuth.ts), mas com um erro de RELACIONAMENTO do PostgREST, porque
// o embed é resolvido via FK entre tabelas, não via lista de colunas.
// Guardado no MÓDULO (não por instância do hook): uma vez detectado,
// toda consulta seguinte de QUALQUER tela que use usePosts (Feed,
// Home, SavedItems) já pede direto o select sem os embeds, em vez de
// repetir o 400 a cada render. Reseta sozinho no próximo carregamento
// da página (ex.: depois que a migration for aplicada).
let gardenEmbedsAvailable: boolean | null = null

function isMissingGardenRelationError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? ''
  const message = error.message ?? ''
  return (
    code === 'PGRST200' || // PostgREST: relacionamento não encontrado no schema cache
    code === 'PGRST205' || // PostgREST: tabela não encontrada no schema cache
    message.includes('schema cache') ||
    message.includes('garden_daily_posts') ||
    message.includes('garden_shares')
  )
}

const COMMENT_SELECT =
  'id,post_id,author_id,content,created_at,parent_comment_id,image_url,author:profiles!post_comments_author_id_fkey(id,full_name,avatar_url)'

/** Quantos comentários-raiz aparecem no card antes de "Ver mais comentários". */
const PREVIEW_COMMENTS = 3

interface UsePostsOptions {
  /**
   * Quando definido, o feed pagina de `pageSize` em `pageSize` (Feed).
   * Sem isso, traz todos os posts do escopo — comportamento usado pela
   * Home, que garimpa a pergunta/comando do dia na lista completa.
   */
  pageSize?: number
  /**
   * Quando true, além das contagens o hook busca EM LOTE (uma consulta
   * por página, nunca por post) os comentários de preview e as
   * contagens de resposta por comentário — para o Feed de Conversa.
   */
  inlineConversation?: boolean
}

export function usePosts(
  communityId: string | null,
  viewerId: string | null,
  refreshToken?: number,
  // Escopo opcional: quando definido, o feed é de um círculo — busca
  // só posts daquele círculo e novos posts recebem esse circle_id.
  // Sem circleId => feed da comunidade (posts com circle_id null),
  // comportamento idêntico ao anterior.
  circleId?: string | null,
  options?: UsePostsOptions,
) {
  const pageSize = options?.pageSize ?? null
  const inlineConversation = options?.inlineConversation ?? false

  const [posts, setPosts] = useState<Post[]>([])
  // Termos extras bloqueados pela profissional + se quem vê é a dona (moderação).
  const [extraTerms, setExtraTerms] = useState<string[]>([])
  const [isModerator, setIsModerator] = useState(false)
  useEffect(() => {
    if (!communityId) return
    let cancelled = false
    void (async () => {
      const [terms, owner] = await Promise.all([
        supabase.from('blocked_terms').select('term').or(`community_id.is.null,community_id.eq.${communityId}`),
        supabase.from('communities').select('owner_id').eq('id', communityId).maybeSingle(),
      ])
      if (cancelled) return
      setExtraTerms(((terms.data ?? []) as { term: string }[]).map((t) => t.term))
      setIsModerator(!!owner.data && (owner.data as { owner_id: string }).owner_id === viewerId)
    })()
    return () => {
      cancelled = true
    }
  }, [communityId, viewerId])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [reactionCounts, setReactionCounts] = useState<Record<string, number>>({})
  const [reactedPostIds, setReactedPostIds] = useState<Set<string>>(new Set())
  // commentCounts = TOTAL de comentários (raízes + respostas) — número
  // mostrado no botão 💬. topLevelCounts = só as raízes — usado para o
  // "(N)" de "Ver mais comentários".
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({})
  const [topLevelCounts, setTopLevelCounts] = useState<Record<string, number>>({})
  const [replyCountByComment, setReplyCountByComment] = useState<Record<string, number>>({})
  const [previewCommentsByPost, setPreviewCommentsByPost] = useState<Record<string, Comment[]>>({})
  // Árvore completa de um post (raízes com `replies`), carregada sob
  // demanda ao clicar em "Ver mais comentários" / responder.
  const [commentsByPost, setCommentsByPost] = useState<Record<string, Comment[]>>({})

  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const pageRef = useRef(0)

  const fetchEngagement = useCallback(
    async (postIds: string[], mode: 'replace' | 'append') => {
      if (postIds.length === 0) {
        if (mode === 'replace') {
          setReactionCounts({})
          setReactedPostIds(new Set())
          setCommentCounts({})
          setTopLevelCounts({})
          setReplyCountByComment({})
          setPreviewCommentsByPost({})
        }
        return
      }

      const [reactionsResult, metaResult] = await Promise.all([
        supabase.from('post_reactions').select('post_id, profile_id').in('post_id', postIds),
        supabase
          .from('post_comments')
          .select('post_id, parent_comment_id')
          .in('post_id', postIds),
      ])

      const rCounts: Record<string, number> = {}
      const reacted = new Set<string>()
      for (const row of (reactionsResult.data ?? []) as {
        post_id: string
        profile_id: string
      }[]) {
        rCounts[row.post_id] = (rCounts[row.post_id] ?? 0) + 1
        if (viewerId && row.profile_id === viewerId) reacted.add(row.post_id)
      }

      const cCounts: Record<string, number> = {}
      const tlCounts: Record<string, number> = {}
      const rcByComment: Record<string, number> = {}
      for (const row of (metaResult.data ?? []) as {
        post_id: string
        parent_comment_id: string | null
      }[]) {
        cCounts[row.post_id] = (cCounts[row.post_id] ?? 0) + 1
        if (row.parent_comment_id) {
          rcByComment[row.parent_comment_id] = (rcByComment[row.parent_comment_id] ?? 0) + 1
        } else {
          tlCounts[row.post_id] = (tlCounts[row.post_id] ?? 0) + 1
        }
      }
      // zera explicitamente os posts sem comentário, para o merge do
      // "append" não deixar buracos e o "Ver mais" sumir corretamente.
      for (const id of postIds) {
        cCounts[id] = cCounts[id] ?? 0
        tlCounts[id] = tlCounts[id] ?? 0
      }

      let previews: Record<string, Comment[]> = {}
      if (inlineConversation) {
        const { data: previewRows } = await supabase
          .from('post_comments')
          .select(COMMENT_SELECT)
          .in('post_id', postIds)
          .is('parent_comment_id', null)
          .order('created_at', { ascending: false })

        const grouped: Record<string, Comment[]> = {}
        for (const row of (previewRows as unknown as Comment[] | null) ?? []) {
          const bucket = grouped[row.post_id] ?? (grouped[row.post_id] = [])
          if (bucket.length < PREVIEW_COMMENTS) bucket.push(row)
        }
        previews = {}
        for (const id of postIds) previews[id] = (grouped[id] ?? []).slice().reverse()
      }

      if (mode === 'replace') {
        setReactionCounts(rCounts)
        setReactedPostIds(reacted)
        setCommentCounts(cCounts)
        setTopLevelCounts(tlCounts)
        setReplyCountByComment(rcByComment)
        if (inlineConversation) setPreviewCommentsByPost(previews)
      } else {
        setReactionCounts((prev) => ({ ...prev, ...rCounts }))
        setReactedPostIds((prev) => {
          const next = new Set(prev)
          for (const id of reacted) next.add(id)
          return next
        })
        setCommentCounts((prev) => ({ ...prev, ...cCounts }))
        setTopLevelCounts((prev) => ({ ...prev, ...tlCounts }))
        setReplyCountByComment((prev) => ({ ...prev, ...rcByComment }))
        if (inlineConversation) setPreviewCommentsByPost((prev) => ({ ...prev, ...previews }))
      }
    },
    [viewerId, inlineConversation],
  )

  const buildScopedQuery = useCallback(
    (select: string) => {
      let query = supabase.from('posts').select(select).eq('community_id', communityId)
      query = circleId ? query.eq('circle_id', circleId) : query.is('circle_id', null)
      return query.order('created_at', { ascending: false })
    },
    [communityId, circleId],
  )

  // Tenta o select com os embeds do Meu Jardim; se o banco ainda não
  // tiver as tabelas (ver isMissingGardenRelationError), cai pro select
  // de sempre — o resto do Feed (texto, imagem, reações, comentários)
  // continua funcionando normalmente. Qualquer OUTRO erro (rede, RLS,
  // comunidade inexistente) não é escondido: volta como está, para o
  // `error`/`fetchError` de sempre ser mostrado.
  const fetchPostsPage = useCallback(
    async (range?: [number, number]) => {
      const run = (select: string) => {
        let query = buildScopedQuery(select)
        if (range) query = query.range(range[0], range[1])
        return query
      }

      if (gardenEmbedsAvailable !== false) {
        const result = await run(POST_SELECT_GARDEN)
        if (!result.error) {
          gardenEmbedsAvailable = true
          return result
        }
        if (!isMissingGardenRelationError(result.error)) {
          return result
        }
        gardenEmbedsAvailable = false
      }

      return run(POST_SELECT_BASE)
    },
    [buildScopedQuery],
  )

  const fetchPosts = useCallback(async () => {
    if (!communityId) {
      setPosts([])
      setReactionCounts({})
      setReactedPostIds(new Set())
      setCommentCounts({})
      setTopLevelCounts({})
      setReplyCountByComment({})
      setPreviewCommentsByPost({})
      setCommentsByPost({})
      setHasMore(false)
      pageRef.current = 0
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)
    pageRef.current = 0

    const { data, error: fetchError } = await fetchPostsPage(pageSize ? [0, pageSize - 1] : undefined)

    if (fetchError) {
      setError(fetchError.message)
      setPosts([])
      setHasMore(false)
      setLoading(false)
      return
    }

    const list = (data as unknown as Post[] | null) ?? []
    setPosts(list)
    setCommentsByPost({}) // descarta árvores expandidas ao recarregar o feed
    setHasMore(pageSize ? list.length === pageSize : false)
    await fetchEngagement(
      list.map((post) => post.id),
      'replace',
    )

    setLoading(false)
  }, [communityId, pageSize, fetchPostsPage, fetchEngagement])

  useEffect(() => {
    fetchPosts()
  }, [fetchPosts, refreshToken])

  const loadMore = useCallback(async () => {
    if (!communityId || !pageSize || loadingMore || !hasMore) return

    setLoadingMore(true)
    const nextPage = pageRef.current + 1
    const from = nextPage * pageSize
    const to = from + pageSize - 1

    const { data, error: fetchError } = await fetchPostsPage([from, to])

    if (fetchError) {
      setLoadingMore(false)
      return
    }

    const more = (data as unknown as Post[] | null) ?? []
    pageRef.current = nextPage
    setPosts((prev) => {
      const seen = new Set(prev.map((p) => p.id))
      return [...prev, ...more.filter((p) => !seen.has(p.id))]
    })
    setHasMore(more.length === pageSize)
    await fetchEngagement(
      more.map((post) => post.id),
      'append',
    )
    setLoadingMore(false)
  }, [communityId, pageSize, hasMore, loadingMore, fetchPostsPage, fetchEngagement])

  async function createPost(
    authorId: string,
    content: string,
    imageUrl?: string | null,
    poll?: { options: string[]; allowMultiple: boolean } | null,
  ): Promise<CreatePostResult> {
    if (!communityId) return { error: 'Sem comunidade selecionada.' }
    if (isBlockedText(content, extraTerms)) return { error: MODERATION_MESSAGE }

    const row = {
      community_id: communityId,
      circle_id: circleId ?? null,
      author_id: authorId,
      content,
      image_url: imageUrl ?? null,
    }

    if (poll && poll.options.length >= 2) {
      // Com enquete: precisa do id da publicação para anexar as opções.
      const { data: created, error: insertError } = await supabase.from('posts').insert(row).select('id').single()
      if (insertError || !created) return { error: insertError?.message ?? 'Falha ao publicar.' }
      const { error: pollError } = await supabase
        .from('post_polls')
        .insert({ post_id: (created as { id: string }).id, options: poll.options, allow_multiple: poll.allowMultiple })
      if (pollError) {
        await fetchPosts()
        return { error: 'A publicação saiu, mas a enquete não pôde ser criada. Tente de novo.' }
      }
    } else {
      const { error: insertError } = await supabase.from('posts').insert(row)
      if (insertError) {
        return { error: insertError.message }
      }
    }

    await fetchPosts()
    return { error: null }
  }

  // Fase 12.5B — upload de UMA imagem para o post, agora no bucket
  // PRIVADO `community-media` (criado na 12.5A), path
  // `${communityId}/posts/${viewerId}/...`. O campo `url` devolvido
  // aqui NÃO é mais uma URL pública utilizável — é o PATH do objeto,
  // que segue intacto até `createPost` → `posts.image_url` (o nome do
  // campo foi mantido para não mexer em `PostComposer`/`Feed`, que só
  // repassam o valor adiante sem renderizá-lo). A leitura resolve esse
  // path numa signed URL sob demanda, via `useSignedImageUrl`
  // (`PostCard`, `PostsModerationPanel`).
  async function uploadPostImage(
    file: File,
  ): Promise<{ url: string | null; error: string | null }> {
    if (!viewerId) return { url: null, error: 'Sem sessão ativa.' }
    if (!communityId) return { url: null, error: 'Sem comunidade selecionada.' }

    const { path, error } = await uploadCommunityMedia(file, communityId, viewerId, 'posts')
    return { url: path, error }
  }

  // Carrega a conversa INTEIRA de um post em UMA consulta e monta a
  // árvore rasa (raízes com `replies`) no cliente — nunca uma consulta
  // por comentário.
  async function fetchComments(postId: string): Promise<CreateCommentResult> {
    const { data, error: fetchError } = await supabase
      .from('post_comments')
      .select(COMMENT_SELECT)
      .eq('post_id', postId)
      .order('created_at', { ascending: true })

    if (fetchError) {
      return { error: fetchError.message }
    }

    const flat = (data as unknown as Comment[]) ?? []
    const tree = buildCommentTree(flat)
    setCommentsByPost((prev) => ({ ...prev, [postId]: tree }))

    // mantém as contagens coerentes com o que acabou de chegar
    setCommentCounts((prev) => ({ ...prev, [postId]: flat.length }))
    setTopLevelCounts((prev) => ({ ...prev, [postId]: tree.length }))
    const rc: Record<string, number> = {}
    for (const root of tree) rc[root.id] = root.reply_count ?? 0
    setReplyCountByComment((prev) => ({ ...prev, ...rc }))

    return { error: null }
  }

  async function addComment(
    postId: string,
    authorId: string,
    content: string,
    parentCommentId: string | null = null,
    imageUrl: string | null = null,
  ): Promise<CreateCommentResult> {
    if (isBlockedText(content, extraTerms)) return { error: MODERATION_MESSAGE }
    const { error: insertError } = await supabase.from('post_comments').insert({
      post_id: postId,
      author_id: authorId,
      content,
      parent_comment_id: parentCommentId,
      image_url: imageUrl,
    })

    if (insertError) {
      return { error: insertError.message }
    }

    setCommentCounts((prev) => ({ ...prev, [postId]: (prev[postId] ?? 0) + 1 }))
    if (!parentCommentId) {
      setTopLevelCounts((prev) => ({ ...prev, [postId]: (prev[postId] ?? 0) + 1 }))
    }
    // recarrega a árvore desse post (1 consulta) — cobre comentário-raiz
    // e resposta, e deixa o card em modo "expandido".
    await fetchComments(postId)
    return { error: null }
  }

  async function toggleReaction(postId: string, profileId: string): Promise<ToggleReactionResult> {
    const hasReacted = reactedPostIds.has(postId)

    if (hasReacted) {
      const { error: deleteError } = await supabase
        .from('post_reactions')
        .delete()
        .eq('post_id', postId)
        .eq('profile_id', profileId)

      if (deleteError) return { error: deleteError.message }

      setReactedPostIds((prev) => {
        const next = new Set(prev)
        next.delete(postId)
        return next
      })
      setReactionCounts((prev) => ({ ...prev, [postId]: Math.max(0, (prev[postId] ?? 1) - 1) }))
      return { error: null }
    }

    const { error: insertError } = await supabase.from('post_reactions').insert({
      post_id: postId,
      profile_id: profileId,
    })

    if (insertError) return { error: insertError.message }

    setReactedPostIds((prev) => new Set(prev).add(postId))
    setReactionCounts((prev) => ({ ...prev, [postId]: (prev[postId] ?? 0) + 1 }))
    return { error: null }
  }

  const failMsg = (e: { message: string } | null) =>
    e ? { error: e.message.includes('conteudo_bloqueado') ? MODERATION_MESSAGE : 'Não foi possível concluir. Tente de novo.' } : { error: null }

  async function refetchOpenThreads() {
    await Promise.all(Object.keys(commentsByPost).map((pid) => fetchComments(pid)))
  }
  async function editPost(postId: string, content: string) {
    const { error: e } = await supabase.from('posts').update({ content }).eq('id', postId)
    if (!e) setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, content } : p)))
    return failMsg(e)
  }
  async function deletePost(postId: string) {
    const { error: e } = await supabase.from('posts').delete().eq('id', postId)
    if (!e) setPosts((prev) => prev.filter((p) => p.id !== postId))
    return failMsg(e)
  }
  async function moderatePost(postId: string) {
    const { error: e } = await supabase.rpc('moderate_post', { p_post_id: postId, p_action: 'remove' })
    if (!e) setPosts((prev) => prev.filter((p) => p.id !== postId))
    return failMsg(e)
  }
  async function editComment(commentId: string, content: string) {
    const { error: e } = await supabase.from('post_comments').update({ content }).eq('id', commentId)
    if (!e) await refetchOpenThreads()
    return failMsg(e)
  }
  async function deleteComment(commentId: string) {
    const { error: e } = await supabase.from('post_comments').delete().eq('id', commentId)
    if (!e) await refetchOpenThreads()
    return failMsg(e)
  }
  async function moderateComment(commentId: string) {
    const { error: e } = await supabase.rpc('moderate_comment', { p_comment_id: commentId })
    if (!e) await refetchOpenThreads()
    return failMsg(e)
  }

  return {
    isModerator,
    editPost,
    deletePost,
    moderatePost,
    editComment,
    deleteComment,
    moderateComment,
    posts,
    loading,
    error,
    createPost,
    uploadPostImage,
    reactionCounts,
    reactedPostIds,
    commentCounts,
    topLevelCounts,
    replyCountByComment,
    commentsByPost,
    previewCommentsByPost,
    toggleReaction,
    fetchComments,
    addComment,
    hasMore,
    loadMore,
    loadingMore,
    refresh: fetchPosts,
  }
}
