import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import type { Profile, ProfileUpdateInput } from '../types/profile'
import { ABOUT_ME_OPTIONS } from '../lib/aboutMeOptions'
import { ProfileGallery } from './ProfileGallery'
import { GardenProfileSummary } from './GardenProfileSummary'
import { CommunitySubscriptionCard } from './CommunitySubscriptionCard'
import { ImageCropper } from './ImageCropper'
import { ProfileBanner } from './ProfileBanner'
import { ProfileVisitStats } from './ProfileVisitStats'
import { SubscriptionLevelCard } from './SubscriptionLevelCard'
import { InviteFriends } from './InviteFriends'
import { CitySaved, InviteDiscountNote, ProfileCityLine } from './ProfileCityExtras'
import { MyNutriPlan } from './MyNutriPlan'
import { ProfileTestimonials } from './ProfileTestimonials'
import { ChangePassword } from './ChangePassword'
import { AccountAdmin } from './AccountAdmin'
import { OnboardingAnswersView } from './OnboardingAnswersView'
import { dateTextToIso, isoToDateText, maskDateText } from '../lib/dateText'

interface MyProfileProps {
  profile: Profile
  onUpdate: (input: ProfileUpdateInput) => Promise<{ error: string | null }>
  onUploadAvatar: (file: File) => Promise<{ error: string | null }>
  onUploadBanner: (file: File) => Promise<{ error: string | null }>
  /** Item 10 — upload cru de uma foto da galeria (bucket `avatars`);
   *  devolve a URL pública, não toca `profiles`. */
  onUploadGalleryPhoto: (file: File) => Promise<{ url: string | null; error: string | null }>
  /** Etapa 7 (evolução/gamificação) — comunidade em foco, só para
   *  resolver a evolução do Meu Jardim aqui (GardenEvolutionSection).
   *  `null` (ex.: Master, que não participa de comunidade) omite o
   *  bloco inteiro — o resto do perfil funciona exatamente igual. */
  communityId: string | null
  /** Etapa 9 (evolução/gamificação) — "Deixar uma opção para acessar o
   *  tutorial novamente", pedido explícito do usuário. */
  onRestartTour: () => void
  /** Reabre o guia "colocar o Círcula na tela do celular". */
  onShowInstallGuide?: () => void
  /** Abre Planos e assinaturas (card Administração). */
  onOpenPlans?: () => void
  /** Abre a tela "Na minha cidade". */
  onOpenCity?: () => void
}

export function MyProfile({
  profile,
  onUpdate,
  onUploadAvatar,
  onUploadBanner,
  onUploadGalleryPhoto,
  communityId,
  onRestartTour,
  onShowInstallGuide,
  onOpenPlans,
  onOpenCity,
}: MyProfileProps) {
  const [editing, setEditing] = useState(false)
  const [fullName, setFullName] = useState(profile.full_name ?? '')
  const [bio, setBio] = useState(profile.bio ?? '')
  const [city, setCity] = useState(profile.city ?? '')
  const [birthCity, setBirthCity] = useState(profile.birth_city ?? '')
  const [birthDate, setBirthDate] = useState(isoToDateText(profile.birth_date))
  const [interests, setInterests] = useState<string[]>(profile.interests)
  const [interestDraft, setInterestDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [crop, setCrop] = useState<{ kind: 'avatar' | 'banner'; file: File } | null>(null)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  )
  // Item 10 — galeria: independente do modo de edição do resto do
  // formulário, igual ao avatar ("Trocar foto" já funciona fora do
  // `editing`). `galleryBusyIndex` identifica qual vaga está enviando
  // (desabilita só aquele slot, não a galeria inteira).
  const [galleryBusyIndex, setGalleryBusyIndex] = useState<number | null>(null)

  function startEditing() {
    setFullName(profile.full_name ?? '')
    setBio(profile.bio ?? '')
    setCity(profile.city ?? '')
    setBirthCity(profile.birth_city ?? '')
    setBirthDate(isoToDateText(profile.birth_date))
    setInterests(profile.interests)
    setInterestDraft('')
    setMessage(null)
    setEditing(true)
  }

  function addInterest() {
    const value = interestDraft.trim()
    if (!value || interests.includes(value)) return
    setInterests([...interests, value])
    setInterestDraft('')
  }

  function removeInterest(value: string) {
    setInterests(interests.filter((item) => item !== value))
  }

  // Item 9 — "Um pouco sobre mim": marcar/desmarcar um item sugerido é o
  // mesmo add/remove de sempre em `interests`, só partindo de uma lista
  // fixa em vez de texto livre.
  function toggleAboutMe(value: string) {
    setInterests((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value],
    )
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setMessage(null)

    const { error } = await onUpdate({
      full_name: fullName.trim() ? fullName.trim() : null,
      bio: bio.trim() ? bio.trim() : null,
      city: city.trim() ? city.trim() : null,
      birth_city: birthCity.trim() ? birthCity.trim() : null,
      birth_date: dateTextToIso(birthDate),
      interests,
    })

    setSaving(false)

    if (error) {
      setMessage({ type: 'error', text: 'Não foi possível salvar agora. Tente novamente.' })
      return
    }

    setMessage({ type: 'success', text: 'Perfil atualizado.' })
    setEditing(false)
  }

  function handlePick(kind: 'avatar' | 'banner') {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (file) setCrop({ kind, file })
    }
  }

  async function handleCropped(file: File) {
    const kind = crop?.kind
    setCrop(null)
    if (!kind) return
    setUploading(true)
    setMessage(null)
    const { error } = kind === 'avatar' ? await onUploadAvatar(file) : await onUploadBanner(file)
    setUploading(false)
    if (error) {
      setMessage({ type: 'error', text: 'Não foi possível enviar a foto agora. Tente novamente.' })
      return
    }
    setMessage({ type: 'success', text: kind === 'avatar' ? 'Foto atualizada.' : 'Banner atualizado.' })
  }

  // Item 10 — galeria: upload "cru" (onUploadGalleryPhoto, bucket
  // `avatars`) seguido de persistir o array via onUpdate, exatamente
  // como CoverImageInput + createCircle/renameCircle já fazem noutras
  // telas. `profile.gallery_photos` é sempre a fonte da verdade — o
  // pai (Dashboard/useAuth) recarrega o perfil após cada onUpdate.
  async function handleGalleryAdd(file: File) {
    setGalleryBusyIndex(profile.gallery_photos.length)
    setMessage(null)

    const { url, error: uploadError } = await onUploadGalleryPhoto(file)
    if (uploadError || !url) {
      setGalleryBusyIndex(null)
      setMessage({ type: 'error', text: 'Não foi possível enviar a foto agora. Tente novamente.' })
      return
    }

    const { error } = await onUpdate({ gallery_photos: [...profile.gallery_photos, url] })
    setGalleryBusyIndex(null)
    if (error) {
      setMessage({ type: 'error', text: 'Não foi possível salvar a foto agora. Tente novamente.' })
      return
    }
    setMessage({ type: 'success', text: 'Foto adicionada.' })
  }

  async function handleGalleryReplace(index: number, file: File) {
    setGalleryBusyIndex(index)
    setMessage(null)

    const { url, error: uploadError } = await onUploadGalleryPhoto(file)
    if (uploadError || !url) {
      setGalleryBusyIndex(null)
      setMessage({ type: 'error', text: 'Não foi possível enviar a foto agora. Tente novamente.' })
      return
    }

    const next = [...profile.gallery_photos]
    next[index] = url
    const { error } = await onUpdate({ gallery_photos: next })
    setGalleryBusyIndex(null)
    if (error) {
      setMessage({ type: 'error', text: 'Não foi possível salvar a foto agora. Tente novamente.' })
      return
    }
    setMessage({ type: 'success', text: 'Foto atualizada.' })
  }

  async function handleGalleryRemove(index: number) {
    setGalleryBusyIndex(index)
    setMessage(null)

    const next = profile.gallery_photos.filter((_, i) => i !== index)
    const { error } = await onUpdate({ gallery_photos: next })
    setGalleryBusyIndex(null)
    if (error) {
      setMessage({ type: 'error', text: 'Não foi possível remover a foto agora. Tente novamente.' })
      return
    }
    setMessage({ type: 'success', text: 'Foto removida.' })
  }

  return (
    <section className="community-card community-card--profile profile-page">
      <ProfileBanner
        bannerUrl={profile.banner_url ?? null}
        avatarUrl={profile.avatar_url}
        name={profile.full_name}
        city={profile.city}
        birthCity={profile.birth_city ?? null}
        bio={profile.bio}
        interests={profile.interests}
        actions={
          <>
            <label className="profile-pick-btn">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 8h3l1.5-2h7L17 8h3v11H4V8Z" />
                <circle cx="12" cy="13" r="3.4" />
              </svg>
              {uploading ? 'Enviando...' : 'Trocar foto'}
              <input type="file" accept="image/*" onChange={handlePick('avatar')} disabled={uploading} hidden />
            </label>
            <label className="profile-pick-btn">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
                <path d="m4 16 4.5-4.5 4 4 2.5-2.5 5 5" />
                <circle cx="15.5" cy="9.5" r="1.3" />
              </svg>
              Trocar banner
              <input type="file" accept="image/*" onChange={handlePick('banner')} disabled={uploading} hidden />
            </label>
          </>
        }
      />

      <ProfileVisitStats profileId={profile.id} />

      {crop && (
        <ImageCropper
          file={crop.file}
          aspect={crop.kind === 'avatar' ? 1 : 9 / 16}
          outputWidth={crop.kind === 'avatar' ? 800 : 1080}
          round={crop.kind === 'avatar'}
          title={crop.kind === 'avatar' ? 'Ajustar sua foto' : 'Ajustar o banner'}
          onCancel={() => setCrop(null)}
          onDone={(f) => void handleCropped(f)}
        />
      )}

      {message && (
        <p className={message.type === 'success' ? 'auth-success' : 'auth-error'}>{message.text}</p>
      )}

      {!editing ? (
        <div className="profile-info-block">
          {/* Bio e interesses já aparecem no cabeçalho do perfil: não repetir aqui. */}
          <OnboardingAnswersView answers={profile.onboarding_answers ?? null} />
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <label htmlFor="profile-name">Nome completo</label>
          <input
            id="profile-name"
            type="text"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />

          <label htmlFor="profile-city">Cidade</label>
          <input
            id="profile-city"
            type="text"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="Ex: Belo Horizonte"
          />

          <label htmlFor="profile-birth-city">Cidade onde nasceu</label>
          <input
            id="profile-birth-city"
            type="text"
            maxLength={120}
            value={birthCity}
            onChange={(event) => setBirthCity(event.target.value)}
          />

          <label htmlFor="profile-birth-date">Data de aniversário</label>
          <input
            id="profile-birth-date"
            type="text"
            inputMode="numeric"
            autoComplete="bday"
            placeholder="dd/mm/aaaa"
            maxLength={10}
            value={birthDate}
            onChange={(event) => setBirthDate(maskDateText(event.target.value))}
          />
          {birthDate.length === 10 && !dateTextToIso(birthDate) && <p className="auth-error">Confira a data: use dia/mês/ano, por exemplo 15/08/1985.</p>}

          <label htmlFor="profile-bio">Sobre você</label>
          <textarea
            id="profile-bio"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            rows={4}
            placeholder="Uma apresentação curta para as outras mulheres."
          />

          {/* Item 9 — "Um pouco sobre mim": caixas de seleção, várias
              marcáveis, opcional (nenhuma obrigatória). Marcar/desmarcar
              só chama `toggleAboutMe`, que lê/grava o mesmo array
              `interests` de sempre — persistência idêntica à de
              "Interesses" abaixo, mesmo `onUpdate` no submit. */}
          <fieldset className="profile-about-me-field">
            <legend>Um pouco sobre mim</legend>
            <p className="profile-field-hint">
              Opcional — marque o que quiser compartilhar com as outras mulheres.
            </p>
            <div className="about-me-options">
              {ABOUT_ME_OPTIONS.map((option) => (
                <label key={option} className="about-me-option">
                  <input
                    type="checkbox"
                    checked={interests.includes(option)}
                    onChange={() => toggleAboutMe(option)}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label htmlFor="profile-interest">Outros interesses</label>
          <div className="interest-tags">
            {interests
              .filter((interest) => !(ABOUT_ME_OPTIONS as readonly string[]).includes(interest))
              .map((interest) => (
                <span key={interest} className="interest-tag">
                  {interest}
                  <button
                    type="button"
                    onClick={() => removeInterest(interest)}
                    aria-label={`Remover ${interest}`}
                  >
                    ×
                  </button>
                </span>
              ))}
          </div>
          <div className="interest-input-row">
            <input
              id="profile-interest"
              type="text"
              value={interestDraft}
              onChange={(event) => setInterestDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  addInterest()
                }
              }}
              placeholder="Ex: corrida, leitura, meditação..."
            />
            <button type="button" onClick={addInterest}>
              Adicionar
            </button>
          </div>

          {message && (
            <p className={message.type === 'success' ? 'auth-success' : 'auth-error'}>
              {message.text}
            </p>
          )}

          <div className="profile-actions">
            <button type="button" className="auth-link" onClick={() => setEditing(false)}>
              Cancelar
            </button>
            <button type="submit" className="profile-save-action" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      )}

      <div className="profile-gallery-section">
        <p className="profile-section-label">Galeria da vida</p>
        <ProfileGallery
          photos={profile.gallery_photos}
          editable
          busyIndex={galleryBusyIndex}
          onAdd={handleGalleryAdd}
          onReplace={handleGalleryReplace}
          onRemove={handleGalleryRemove}
          social={{ ownerId: profile.id, viewerId: profile.id }}
        />
      </div>

      <ProfileTestimonials profileId={profile.id} communityId={communityId ?? null} viewerId={profile.id} />

      {onOpenCity && (
        <div className="profile-city-section">
          <p className="profile-section-label profile-section-label--spaced">Na minha cidade</p>
          <ProfileCityLine onOpen={onOpenCity} />
          <CitySaved uid={profile.id} />
        </div>
      )}

      {communityId && (
        <div className="profile-garden-section">
          <p className="profile-section-label profile-section-label--garden">Meu Jardim</p>
          <GardenProfileSummary communityId={communityId} profileId={profile.id} />
        </div>
      )}

      {!editing && (
        <div className="profile-actions-row profile-actions-row--inline">
          <button type="button" className="profile-edit-action" onClick={startEditing}>
            Editar perfil
          </button>
          <button type="button" className="profile-secondary-action" onClick={onRestartTour}>
            Rever tour
          </button>
          {onShowInstallGuide && (
            <button type="button" className="profile-secondary-action" onClick={onShowInstallGuide}>
              Círcula na tela
            </button>
          )}
        </div>
      )}

      {profile.role === 'member' && <MyNutriPlan />}

      {profile.role === 'member' && communityId && (
        <div className="profile-invite-section">
          <p className="profile-section-label profile-section-label--spaced">Convidar amigas</p>
          <InviteDiscountNote />
          <InviteFriends communityId={communityId} />
        </div>
      )}

      {profile.role === 'member' && communityId && (
        <div className="profile-subscription-section">
          <p className="profile-section-label profile-section-label--spaced">Minha assinatura</p>
          <SubscriptionLevelCard communityId={communityId} profileId={profile.id} />
          <CommunitySubscriptionCard communityId={communityId} />
        </div>
      )}

      {!editing && (profile.role === 'member' ? <AccountAdmin onOpenPlans={onOpenPlans} /> : <ChangePassword />)}
    </section>
  )
}
