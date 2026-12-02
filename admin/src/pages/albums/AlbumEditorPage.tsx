import { FormEvent, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { LuArrowDown, LuArrowUp, LuPlus, LuTrash2 } from 'react-icons/lu'
import { useConfig } from '../../auth/session'
import { Dialog } from '../../components/Dialog'
import { Switch, TextAreaField, TextField } from '../../components/Field'
import { changedFields, SaveBar, useFormState, useUnsavedChanges } from '../../components/Form'
import { ErrorBlock, LoadingBlock, PageHeader, Panel, StatusBadge } from '../../components/Page'
import { PlayButton } from '../../components/Player'
import { useToast } from '../../components/Toast'
import { ImageInput } from '../../components/Upload'
import { api, ApiError, errorMessage } from '../../lib/api'
import { formatDuration, plural, toDateInput } from '../../lib/format'
import { resolveMediaUrl } from '../../lib/media'
import type { Album, Song } from '../../lib/types'

type AlbumForm = {
  title: string
  releaseDate: string
  description: string
  coverImage: string | null
  isPublished: boolean
}

const toForm = (album?: Album): AlbumForm => ({
  title: album?.title ?? '',
  releaseDate: toDateInput(album?.releaseDate),
  description: album?.description ?? '',
  coverImage: album?.coverImage ?? null,
  isPublished: album?.isPublished ?? false,
})

const toPayload = (form: AlbumForm) => ({
  title: form.title.trim(),
  releaseDate: form.releaseDate || null,
  description: form.description.trim() || null,
  coverImage: form.coverImage,
  isPublished: form.isPublished,
})

export default function AlbumEditorPage({ id }: { id?: string }) {
  const query = useQuery({
    queryKey: ['album', id],
    queryFn: async () => (await api.get<Album>(`/albums/${id}`)).data,
    enabled: Boolean(id),
  })

  if (id && query.isPending) return <LoadingBlock rows={8} />
  if (id && query.isError) {
    return (
      <>
        <PageHeader title="Album" back={{ to: '/albums', label: 'Tous les albums' }} />
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      </>
    )
  }
  return <AlbumEditor album={query.data} />
}

function AlbumEditor({ album }: { album?: Album }) {
  const isNew = !album
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const form = useFormState<AlbumForm>(toForm(album))
  const { values, set, errors, setErrors } = form
  const { dialog, allowNavigation } = useUnsavedChanges(form.dirty)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['albums'] })
    queryClient.invalidateQueries({ queryKey: ['songs'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const save = useMutation({
    mutationFn: async (payload: Record<string, unknown>) =>
      isNew ? (await api.post<Album>('/albums', payload)).data : (await api.patch<Album>(`/albums/${album!.id}`, payload)).data,
    onSuccess: (saved) => {
      refresh()
      if (isNew) {
        toast.success('Album créé. Ajoutez maintenant ses titres.')
        allowNavigation()
        navigate(`/albums/${saved.id}`, { replace: true })
      } else {
        queryClient.setQueryData(['album', saved.id], saved)
        form.reset(toForm(saved))
        toast.success('Modifications enregistrées.')
      }
    },
    onError: (error) => {
      if (error instanceof ApiError) setErrors(error.fields)
      toast.error(errorMessage(error))
    },
  })

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!values.title.trim()) {
      setErrors({ title: 'Le titre de l’album est obligatoire.' })
      toast.error('Vérifiez les champs signalés.')
      return
    }
    const payload = toPayload(values)
    save.mutate(isNew ? payload : changedFields(payload, toPayload(form.saved)))
  }

  return (
    <>
      <form onSubmit={handleSubmit} noValidate>
        <PageHeader
          title={isNew ? 'Nouvel album' : album.title}
          back={{ to: '/albums', label: 'Tous les albums' }}
          status={!isNew && <StatusBadge published={album.isPublished} />}
        />

        <div className="sleeve">
          <div className="sleeve-cover">
            <ImageInput
              label="Pochette"
              value={values.coverImage}
              onChange={(url) => set('coverImage', url)}
              hint="Image carrée, au moins 1400 × 1400 pixels pour un rendu net."
              error={errors.coverImage}
            />
          </div>
          <div className="sleeve-fields stack">
            <TextField
              label="Titre de l’album"
              value={values.title}
              onChange={(event) => set('title', event.target.value)}
              error={errors.title}
              maxLength={200}
              autoFocus={isNew}
            />
            <TextField
              label="Date de sortie"
              optional
              type="date"
              value={values.releaseDate}
              onChange={(event) => set('releaseDate', event.target.value)}
              error={errors.releaseDate}
              hint="Les albums sont classés du plus récent au plus ancien sur le site."
            />
            <TextAreaField
              label="Présentation"
              optional
              rows={4}
              maxLength={5000}
              value={values.description}
              onChange={(event) => set('description', event.target.value)}
              error={errors.description}
            />
            <Switch
              checked={values.isPublished}
              onChange={(checked) => set('isPublished', checked)}
              label="Visible sur le site"
              description={
                values.isPublished
                  ? 'L’album et ses titres en ligne sont visibles par les visiteurs.'
                  : 'Brouillon : préparez l’album tranquillement, il restera caché jusqu’à sa publication.'
              }
            />
          </div>
        </div>

        <SaveBar dirty={form.dirty} saving={save.isPending} isNew={isNew} submitLabel={isNew ? 'Créer l’album' : 'Enregistrer'} />
      </form>

      {isNew ? (
        <Panel title="Titres de l’album" className="tracklist-panel">
          <p className="muted">Créez l’album pour pouvoir y ajouter des titres.</p>
        </Panel>
      ) : (
        <>
          <Tracklist album={album} onChange={refresh} />
          <Panel title="Suppression" className="panel-danger">
            <p className="field-hint">Retire l’album du site. Vous pourrez choisir de garder ses titres comme singles.</p>
            <button type="button" className="btn btn-danger-ghost" onClick={() => setDeleteOpen(true)}>
              <LuTrash2 aria-hidden /> Supprimer l’album
            </button>
          </Panel>
          <DeleteAlbumDialog
            album={album}
            open={deleteOpen}
            onClose={() => setDeleteOpen(false)}
            onDeleted={() => {
              refresh()
              allowNavigation()
              navigate('/albums')
            }}
          />
        </>
      )}
      {dialog}
    </>
  )
}

function Tracklist({ album, onChange }: { album: Album; onChange: () => void }) {
  const config = useConfig()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [tracks, setTracks] = useState<Song[]>(album.songs ?? [])
  const [attachId, setAttachId] = useState('')

  useEffect(() => setTracks(album.songs ?? []), [album.songs])

  const singles = useQuery({
    queryKey: ['songs', { album: 'singles', status: '', q: '' }],
    queryFn: async () => (await api.get<Song[]>('/songs', { params: { album: 'singles' } })).data,
  })

  const reorder = useMutation({
    mutationFn: async (ordered: Song[]) => (await api.put<Song[]>(`/albums/${album.id}/tracks`, { songIds: ordered.map((song) => song.id) })).data,
    onSuccess: (saved) => {
      setTracks(saved)
      queryClient.setQueryData<Album>(['album', album.id], (current) => (current ? { ...current, songs: saved } : current))
      toast.success('Ordre des titres enregistré.')
    },
    onError: (error) => {
      setTracks(album.songs ?? [])
      toast.error(errorMessage(error))
    },
  })

  const attach = useMutation({
    mutationFn: async (songId: string) => (await api.patch<Song>(`/songs/${songId}`, { albumId: album.id })).data,
    onSuccess: (song) => {
      setAttachId('')
      queryClient.invalidateQueries({ queryKey: ['album', album.id] })
      onChange()
      toast.success(`« ${song.title} » a été ajouté à l’album.`)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const move = (index: number, offset: number) => {
    const next = [...tracks]
    const [moved] = next.splice(index, 1)
    next.splice(index + offset, 0, moved)
    setTracks(next)
    reorder.mutate(next)
  }

  const totalSeconds = tracks.reduce((sum, song) => sum + (song.duration ?? 0), 0)

  return (
    <Panel
      title="Titres de l’album"
      className="tracklist-panel"
      description={
        tracks.length
          ? `${plural(tracks.length, 'titre')}${totalSeconds ? `, ${formatDuration(totalSeconds)} au total` : ''}. L’ordre ci-dessous est celui affiché sur le site.`
          : undefined
      }
      actions={
        <Link to={`/titres/nouveau?album=${album.id}`} className="btn btn-primary btn-sm">
          <LuPlus aria-hidden /> Nouveau titre
        </Link>
      }
    >
      {!album.isPublished && tracks.length > 0 && (
        <p className="notice draft-callout">
          Cet album est en brouillon : il n’apparaît pas encore sur le site. Activez « Visible sur le site » plus haut, puis
          enregistrez pour le publier.
        </p>
      )}
      {tracks.length === 0 ? (
        <p className="muted">Aucun titre dans cet album pour l’instant.</p>
      ) : (
        <ol className="tracklist">
          {tracks.map((song, index) => {
            const audio = resolveMediaUrl(song.audioUrl, config.siteUrl)
            return (
              <li key={song.id} className="track">
                <span className="track-number numeric" aria-hidden>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="track-play">
                  {audio ? <PlayButton src={audio} title={song.title} size="sm" /> : <span className="play-placeholder" aria-hidden />}
                </span>
                <Link to={`/titres/${song.id}?album=${album.id}`} className="track-title">
                  {song.title}
                  {!song.isPublished && <span className="inline-warning">Brouillon</span>}
                  {!audio && !song.youtubeUrl && <span className="inline-warning">Sans son</span>}
                </Link>
                <span className="track-duration numeric">{formatDuration(song.duration)}</span>
                <span className="track-move">
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0 || reorder.isPending}
                    aria-label={`Monter ${song.title}`}
                  >
                    <LuArrowUp aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => move(index, 1)}
                    disabled={index === tracks.length - 1 || reorder.isPending}
                    aria-label={`Descendre ${song.title}`}
                  >
                    <LuArrowDown aria-hidden />
                  </button>
                </span>
              </li>
            )
          })}
        </ol>
      )}

      {singles.data && singles.data.length > 0 && (
        <div className="attach-row">
          <label className="field-label" htmlFor="attach-song">
            Ajouter un single existant à cet album
          </label>
          <div className="attach-controls">
            <select id="attach-song" className="select" value={attachId} onChange={(event) => setAttachId(event.target.value)}>
              <option value="">Choisir un titre</option>
              {singles.data.map((song) => (
                <option key={song.id} value={song.id}>
                  {song.title}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-secondary" disabled={!attachId || attach.isPending} onClick={() => attach.mutate(attachId)}>
              Ajouter
            </button>
          </div>
        </div>
      )}
    </Panel>
  )
}

function DeleteAlbumDialog({ album, open, onClose, onDeleted }: { album: Album; open: boolean; onClose: () => void; onDeleted: () => void }) {
  const toast = useToast()
  const [withSongs, setWithSongs] = useState(false)
  const count = album.songs?.length ?? 0

  const remove = useMutation({
    mutationFn: async () => api.delete(`/albums/${album.id}`, { params: { withSongs: withSongs ? 'true' : undefined } }),
    onSuccess: () => {
      toast.success(`L’album « ${album.title} » a été supprimé.`)
      onClose()
      onDeleted()
    },
  })

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Supprimer « ${album.title} » ?`}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Annuler
          </button>
          <button type="button" className="btn btn-danger" onClick={() => remove.mutate()} disabled={remove.isPending}>
            {!withSongs || !count ? 'Supprimer l’album' : count === 1 ? 'Supprimer l’album et son titre' : `Supprimer l’album et ses ${count} titres`}
          </button>
        </>
      }
    >
      <div className="stack">
        {remove.isError && (
          <p className="notice notice-error" role="alert">
            {errorMessage(remove.error)}
          </p>
        )}
        <p>L’album et sa pochette seront retirés du site. Cette action est définitive.</p>
        {count > 0 && (
          <label className="checkbox">
            <input type="checkbox" checked={withSongs} onChange={(event) => setWithSongs(event.target.checked)} />
            <span>
              {count === 1 ? 'Supprimer aussi son titre' : `Supprimer aussi ses ${count} titres`}
              <small>
                {count === 1 ? 'Sinon, il est conservé et devient un single.' : 'Sinon, ils sont conservés et deviennent des singles.'}
              </small>
            </span>
          </label>
        )}
      </div>
    </Dialog>
  )
}
