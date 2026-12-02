import { FormEvent, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { LuTrash2 } from 'react-icons/lu'
import { useConfig } from '../../auth/session'
import { useConfirm } from '../../components/Dialog'
import { SelectField, Switch, TextAreaField, TextField } from '../../components/Field'
import { changedFields, SaveBar, useFormState, useUnsavedChanges } from '../../components/Form'
import { ErrorBlock, LoadingBlock, PageHeader, Panel, StatusBadge } from '../../components/Page'
import { useToast } from '../../components/Toast'
import { AudioInput, ImageInput } from '../../components/Upload'
import { YoutubeField } from '../../components/YoutubeField'
import { api, ApiError, errorMessage } from '../../lib/api'
import { formatDuration, parseDuration, toDateInput } from '../../lib/format'
import { thumbnailUrl } from '../../lib/media'
import type { Album, Song } from '../../lib/types'

type SongForm = {
  title: string
  albumId: string
  audioUrl: string | null
  coverImage: string | null
  youtubeUrl: string
  lyrics: string
  duration: string
  releaseDate: string
  isPublished: boolean
}

const toForm = (song?: Song, albumId = ''): SongForm => ({
  title: song?.title ?? '',
  albumId: song?.albumId ?? albumId,
  audioUrl: song?.audioUrl ?? null,
  coverImage: song?.coverImage ?? null,
  youtubeUrl: song?.youtubeUrl ?? '',
  lyrics: song?.lyrics ?? '',
  duration: formatDuration(song?.duration),
  releaseDate: toDateInput(song?.releaseDate),
  isPublished: song?.isPublished ?? true,
})

const toPayload = (form: SongForm) => ({
  title: form.title.trim(),
  albumId: form.albumId || null,
  audioUrl: form.audioUrl,
  coverImage: form.coverImage,
  youtubeUrl: form.youtubeUrl.trim() || null,
  lyrics: form.lyrics.trim() || null,
  duration: parseDuration(form.duration) ?? null,
  releaseDate: form.releaseDate || null,
  isPublished: form.isPublished,
})

export default function SongEditorPage({ id }: { id?: string }) {
  const isNew = !id
  const songQuery = useQuery({
    queryKey: ['song', id],
    queryFn: async () => (await api.get<Song>(`/songs/${id}`)).data,
    enabled: !isNew,
  })

  if (!isNew && songQuery.isPending) return <LoadingBlock rows={8} />
  if (!isNew && songQuery.isError) {
    return (
      <>
        <PageHeader title="Titre" back={{ to: '/titres', label: 'Tous les titres' }} />
        <ErrorBlock message={errorMessage(songQuery.error)} onRetry={() => void songQuery.refetch()} />
      </>
    )
  }
  return <SongEditor song={songQuery.data} />
}

function SongEditor({ song }: { song?: Song }) {
  const isNew = !song
  const config = useConfig()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const confirm = useConfirm()
  const [params] = useSearchParams()
  const fromAlbum = params.get('album') ?? ''
  const form = useFormState<SongForm>(toForm(song, fromAlbum))
  const { values, set, errors, setErrors } = form
  const { dialog, allowNavigation } = useUnsavedChanges(form.dirty)
  const durationTouched = useRef(Boolean(song?.duration))

  const albums = useQuery({ queryKey: ['albums'], queryFn: async () => (await api.get<Album[]>('/albums')).data })
  const selectedAlbum = albums.data?.find((album) => album.id === values.albumId)
  const backTo = fromAlbum ? `/albums/${fromAlbum}` : '/titres'

  const save = useMutation({
    mutationFn: async (payload: Record<string, unknown>) =>
      isNew ? (await api.post<Song>('/songs', payload)).data : (await api.patch<Song>(`/songs/${song!.id}`, payload)).data,
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['songs'] })
      queryClient.invalidateQueries({ queryKey: ['albums'] })
      queryClient.invalidateQueries({ queryKey: ['album'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.setQueryData(['song', saved.id], saved)
      if (isNew) {
        toast.success(`« ${saved.title} » a été ajouté.`)
        allowNavigation()
        navigate(saved.albumId && fromAlbum ? `/albums/${saved.albumId}` : '/titres')
      } else {
        form.reset(toForm(saved))
        toast.success('Modifications enregistrées.')
      }
    },
    onError: (error) => {
      if (error instanceof ApiError) setErrors(error.fields)
      toast.error(errorMessage(error))
    },
  })

  const remove = useMutation({
    mutationFn: async () => api.delete(`/songs/${song!.id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['songs'] })
      queryClient.invalidateQueries({ queryKey: ['albums'] })
      queryClient.invalidateQueries({ queryKey: ['album'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(`« ${song!.title} » a été supprimé.`)
      allowNavigation()
      navigate(backTo)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!values.title.trim()) nextErrors.title = 'Le titre du morceau est obligatoire.'
    const duration = parseDuration(values.duration)
    if (duration === undefined) nextErrors.duration = 'Écrivez la durée sous la forme 3:45.'
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      toast.error('Vérifiez les champs signalés.')
      return
    }
    const payload = toPayload(values)
    save.mutate(isNew ? payload : changedFields(payload, toPayload(form.saved)))
  }

  const handleDelete = async () => {
    const ok = await confirm({
      title: `Supprimer « ${song!.title} » ?`,
      message: 'Le titre et son fichier audio seront retirés du site. Cette action est définitive.',
      confirmLabel: 'Supprimer le titre',
      danger: true,
    })
    if (ok) remove.mutate()
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <PageHeader
        title={isNew ? 'Nouveau titre' : song.title}
        back={{ to: backTo, label: fromAlbum ? 'Retour à l’album' : 'Tous les titres' }}
        status={!isNew && <StatusBadge published={song.isPublished} />}
      />

      <div className="editor">
        <div className="editor-main">
          <Panel title="Le morceau">
            <div className="stack">
              <TextField
                label="Titre du morceau"
                value={values.title}
                onChange={(event) => set('title', event.target.value)}
                error={errors.title}
                maxLength={200}
                autoFocus={isNew}
              />
              <AudioInput
                value={values.audioUrl}
                title={values.title}
                duration={parseDuration(values.duration) ?? null}
                error={errors.audioUrl}
                onChange={(url, details) =>
                  // The upload may finish after other edits: always start from the latest values.
                  form.setValues((current) => ({
                    ...current,
                    audioUrl: url,
                    duration:
                      details?.duration && (!durationTouched.current || !current.duration)
                        ? formatDuration(details.duration)
                        : current.duration,
                    title: current.title.trim() || !details?.fileName ? current.title : details.fileName.replace(/\.[^.]+$/, ''),
                  }))
                }
              />
              <TextField
                label="Durée"
                optional
                className="input-short numeric"
                placeholder="3:45"
                value={values.duration}
                onChange={(event) => {
                  durationTouched.current = true
                  set('duration', event.target.value)
                }}
                error={errors.duration}
                hint="Remplie automatiquement à l’envoi du fichier audio."
                inputMode="numeric"
              />
            </div>
          </Panel>

          <Panel title="Clip vidéo" description="S’il existe un clip sur YouTube, il sera proposé à côté du morceau.">
            <YoutubeField value={values.youtubeUrl} onChange={(value) => set('youtubeUrl', value)} error={errors.youtubeUrl} optional />
          </Panel>

          <Panel title="Paroles">
            <TextAreaField
              label="Paroles du morceau"
              optional
              rows={10}
              maxLength={20000}
              value={values.lyrics}
              onChange={(event) => set('lyrics', event.target.value)}
              error={errors.lyrics}
              hint="Les retours à la ligne sont conservés tels quels sur le site."
            />
          </Panel>
        </div>

        <aside className="editor-side">
          <Panel title="Publication">
            <div className="stack">
              <Switch
                checked={values.isPublished}
                onChange={(checked) => set('isPublished', checked)}
                label="Visible sur le site"
                description={
                  values.isPublished
                    ? 'Les visiteurs peuvent écouter ce titre.'
                    : 'Brouillon : seul cet espace le voit.'
                }
              />
              <TextField
                label="Date de sortie"
                optional
                type="date"
                value={values.releaseDate}
                onChange={(event) => set('releaseDate', event.target.value)}
                error={errors.releaseDate}
              />
            </div>
          </Panel>

          <Panel title="Album">
            <SelectField
              label="Ce titre fait partie de"
              value={values.albumId}
              onChange={(event) => set('albumId', event.target.value)}
              error={errors.albumId}
            >
              <option value="">Aucun album (single)</option>
              {albums.data?.map((album) => (
                <option key={album.id} value={album.id}>
                  {album.title}
                  {album.isPublished ? '' : ' (brouillon)'}
                </option>
              ))}
            </SelectField>
            {selectedAlbum && !selectedAlbum.isPublished && values.isPublished && (
              <p className="field-hint side-note">L’album est encore en brouillon : ce titre n’apparaîtra qu’une fois l’album publié.</p>
            )}
          </Panel>

          <Panel title="Pochette">
            {values.albumId && !values.coverImage && selectedAlbum?.coverImage ? (
              <div className="inherited-cover">
                <img src={thumbnailUrl(selectedAlbum.coverImage, config.siteUrl) ?? ''} alt="" />
                <p className="field-hint">La pochette de l’album « {selectedAlbum.title} » est utilisée.</p>
              </div>
            ) : null}
            <ImageInput
              label={values.albumId ? 'Pochette propre à ce titre' : 'Pochette du single'}
              value={values.coverImage}
              onChange={(url) => set('coverImage', url)}
              hint="Image carrée, au moins 1000 × 1000 pixels."
              error={errors.coverImage}
            />
          </Panel>

          {!isNew && (
            <Panel title="Suppression" className="panel-danger">
              <p className="field-hint">Retire le titre du site et efface son fichier audio.</p>
              <button type="button" className="btn btn-danger-ghost" onClick={handleDelete} disabled={remove.isPending}>
                <LuTrash2 aria-hidden /> Supprimer ce titre
              </button>
            </Panel>
          )}
        </aside>
      </div>

      <SaveBar dirty={form.dirty} saving={save.isPending} isNew={isNew} submitLabel={isNew ? 'Ajouter le titre' : 'Enregistrer'} />
      {dialog}
    </form>
  )
}
