import { FormEvent, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FaFacebook, FaInstagram, FaSnapchat, FaSpotify, FaTiktok, FaXTwitter, FaYoutube } from 'react-icons/fa6'
import type { IconType } from 'react-icons'
import { Field } from '../components/Field'
import { changedFields, SaveBar, useFormState, useUnsavedChanges } from '../components/Form'
import { ErrorBlock, LoadingBlock, PageHeader, Panel } from '../components/Page'
import { useToast } from '../components/Toast'
import { ImageInput } from '../components/Upload'
import { api, ApiError, errorMessage } from '../lib/api'
import type { Artist, SocialNetwork } from '../lib/types'

const LANGUAGES = [
  { key: 'fr', label: 'Français' },
  { key: 'en', label: 'English' },
  { key: 'wo', label: 'Wolof' },
] as const

type Language = (typeof LANGUAGES)[number]['key']

const NETWORKS: Array<{ key: SocialNetwork; label: string; icon: IconType; placeholder: string }> = [
  { key: 'instagram', label: 'Instagram', icon: FaInstagram, placeholder: 'https://www.instagram.com/…' },
  { key: 'tiktok', label: 'TikTok', icon: FaTiktok, placeholder: 'https://www.tiktok.com/@…' },
  { key: 'youtube', label: 'YouTube', icon: FaYoutube, placeholder: 'https://www.youtube.com/@…' },
  { key: 'facebook', label: 'Facebook', icon: FaFacebook, placeholder: 'https://www.facebook.com/…' },
  { key: 'snapchat', label: 'Snapchat', icon: FaSnapchat, placeholder: 'https://www.snapchat.com/add/…' },
  { key: 'spotify', label: 'Spotify', icon: FaSpotify, placeholder: 'https://open.spotify.com/artist/…' },
  { key: 'twitter', label: 'X (Twitter)', icon: FaXTwitter, placeholder: 'https://x.com/…' },
]

type ProfileForm = {
  bio: Record<Language, string>
  profileImage: string | null
  socialLinks: Record<SocialNetwork, string>
}

const toForm = (artist: Artist): ProfileForm => ({
  bio: { fr: artist.bio ?? '', en: artist.bioTranslations?.en ?? '', wo: artist.bioTranslations?.wo ?? '' },
  profileImage: artist.profileImage,
  socialLinks: Object.fromEntries(NETWORKS.map(({ key }) => [key, artist.socialLinks?.[key] ?? ''])) as Record<SocialNetwork, string>,
})

const toPayload = (form: ProfileForm) => ({
  bio: form.bio.fr.trim(),
  bioTranslations: { en: form.bio.en.trim(), wo: form.bio.wo.trim() },
  profileImage: form.profileImage,
  socialLinks: Object.fromEntries(Object.entries(form.socialLinks).map(([key, value]) => [key, value.trim()])),
})

const paragraphCount = (text: string) => text.split(/\n\s*\n/).filter((part) => part.trim()).length

export default function ProfilePage() {
  const query = useQuery({ queryKey: ['artist'], queryFn: async () => (await api.get<Artist>('/artist')).data })

  if (query.isPending) return <LoadingBlock rows={8} />
  if (query.isError) {
    return (
      <>
        <PageHeader title="Biographie" />
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      </>
    )
  }
  return <ProfileEditor artist={query.data} />
}

function ProfileEditor({ artist }: { artist: Artist }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const form = useFormState<ProfileForm>(toForm(artist))
  const { values, setValues, errors, setErrors } = form
  const { dialog } = useUnsavedChanges(form.dirty)
  const [language, setLanguage] = useState<Language>('fr')

  const save = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => (await api.patch<Artist>('/artist', payload)).data,
    onSuccess: (saved) => {
      queryClient.setQueryData(['artist'], saved)
      form.reset(toForm(saved))
      toast.success('Biographie enregistrée. Elle est déjà visible sur le site.')
    },
    onError: (error) => {
      if (error instanceof ApiError) setErrors(error.fields)
      toast.error(errorMessage(error))
    },
  })

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(changedFields(toPayload(values), toPayload(form.saved)))
  }

  const setBio = (value: string) => setValues((current) => ({ ...current, bio: { ...current.bio, [language]: value } }))
  const bioError = language === 'fr' ? errors.bio : errors[`bioTranslations.${language}`]
  const currentText = values.bio[language]
  const paragraphs = paragraphCount(currentText)

  return (
    <form onSubmit={handleSubmit} noValidate>
      <PageHeader title="Biographie" description="Le texte, la photo et les liens affichés dans la section Biographie du site." />

      <div className="editor">
        <div className="editor-main">
          <Panel title="Texte de la biographie">
            <div className="tabs language-tabs" role="tablist" aria-label="Langue du texte">
              {LANGUAGES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  className="tab"
                  aria-selected={language === item.key}
                  onClick={() => setLanguage(item.key)}
                >
                  {item.label}
                  {item.key !== 'fr' && !values.bio[item.key].trim() && <span className="tab-note">vide</span>}
                </button>
              ))}
            </div>
            <Field
              label={language === 'fr' ? 'Biographie en français' : language === 'en' ? 'Biographie en anglais' : 'Biographie en wolof'}
              optional={language !== 'fr'}
              error={bioError}
              counter={currentText ? `${paragraphs} paragraphe${paragraphs > 1 ? 's' : ''}` : undefined}
              hint={
                language === 'fr'
                  ? 'Laissez une ligne vide entre deux paragraphes. La page d’accueil affiche les trois premiers, le texte complet s’ouvre avec « Lire la biographie complète ».'
                  : 'Si ce texte reste vide, les visiteurs qui lisent le site dans cette langue verront la version française.'
              }
            >
              {(aria) => (
                <textarea
                  className="textarea textarea-tall"
                  rows={16}
                  maxLength={20000}
                  value={currentText}
                  onChange={(event) => setBio(event.target.value)}
                  lang={language}
                  {...aria}
                />
              )}
            </Field>
          </Panel>
        </div>

        <aside className="editor-side">
          <Panel title="Photo">
            <ImageInput
              label="Photo de la biographie"
              shape="portrait"
              value={values.profileImage}
              onChange={(url) => setValues((current) => ({ ...current, profileImage: url }))}
              hint="Un portrait vertical rend le mieux. Sans photo, celle du site est conservée."
              error={errors.profileImage}
            />
          </Panel>

          <Panel title="Réseaux sociaux" description="Liens affichés en bas de chaque page du site. Laissez vide pour masquer un réseau.">
            <div className="social-fields">
              {NETWORKS.map(({ key, label, icon: Icon, placeholder }) => (
                <Field key={key} label={label} error={errors[`socialLinks.${key}`]}>
                  {(aria) => (
                    <div className="input-with-icon">
                      <Icon aria-hidden />
                      <input
                        className="input"
                        type="url"
                        inputMode="url"
                        placeholder={placeholder}
                        value={values.socialLinks[key]}
                        onChange={(event) =>
                          setValues((current) => ({ ...current, socialLinks: { ...current.socialLinks, [key]: event.target.value } }))
                        }
                        {...aria}
                      />
                    </div>
                  )}
                </Field>
              ))}
            </div>
          </Panel>
        </aside>
      </div>

      <SaveBar dirty={form.dirty} saving={save.isPending} />
      {dialog}
    </form>
  )
}
