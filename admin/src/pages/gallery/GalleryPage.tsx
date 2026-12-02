import { FormEvent, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { LuCircleAlert, LuCircleCheck, LuImagePlus, LuImages, LuPencil, LuPlus, LuVideo } from 'react-icons/lu'
import { useConfig } from '../../auth/session'
import { Dialog, useConfirm } from '../../components/Dialog'
import { TextAreaField, TextField } from '../../components/Field'
import { changedFields } from '../../components/Form'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader, Spinner } from '../../components/Page'
import { useToast } from '../../components/Toast'
import { DropZone, IMAGE_ACCEPT } from '../../components/Upload'
import { YoutubeField } from '../../components/YoutubeField'
import { api, ApiError, errorMessage, uploadFile } from '../../lib/api'
import { formatBytes, formatDuration, parseDuration, plural } from '../../lib/format'
import { resolveMediaUrl, thumbnailUrl } from '../../lib/media'
import type { GalleryItem } from '../../lib/types'
import { youtubeId, youtubeStartTime, youtubeThumbnail } from '../../lib/youtube'

const DEFAULT_CATEGORIES = ['Concert', 'Studio', 'Backstage', 'Shooting', 'Clip', 'Interview']

const titleFromFile = (name: string) => {
  const stem = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!stem || /^(img|dsc|photo|image|whatsapp image)\b/i.test(stem) || /^\d[\d\s]*$/.test(stem)) return 'Photo'
  return stem.charAt(0).toUpperCase() + stem.slice(1)
}

const videoMeta = (video: GalleryItem) => {
  const text = [video.category, video.startTime ? `démarre à ${formatDuration(video.startTime)}` : null].filter(Boolean).join(', ')
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'YouTube'
}

type UploadItem = { key: string; name: string; progress: number; state: 'waiting' | 'uploading' | 'done' | 'error'; message?: string }

export default function GalleryPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('onglet') === 'videos' ? 'videos' : 'photos'
  const query = useQuery({ queryKey: ['gallery'], queryFn: async () => (await api.get<GalleryItem[]>('/gallery')).data })

  const photos = useMemo(() => query.data?.filter((item) => item.type === 'photo') ?? [], [query.data])
  const videos = useMemo(() => query.data?.filter((item) => item.type === 'video') ?? [], [query.data])
  const categories = useMemo(
    () => [...new Set([...DEFAULT_CATEGORIES, ...(query.data ?? []).map((item) => item.category).filter((value): value is string => Boolean(value))])],
    [query.data]
  )

  return (
    <>
      <PageHeader title="Galerie" description="Les photos et vidéos présentées sur le site." />

      <div className="tabs page-tabs" role="tablist" aria-label="Type de contenu">
        <button type="button" role="tab" className="tab" aria-selected={tab === 'photos'} onClick={() => setParams({}, { replace: true })}>
          <LuImages aria-hidden /> Photos {query.data && <span className="tab-count numeric">{photos.length}</span>}
        </button>
        <button
          type="button"
          role="tab"
          className="tab"
          aria-selected={tab === 'videos'}
          onClick={() => setParams({ onglet: 'videos' }, { replace: true })}
        >
          <LuVideo aria-hidden /> Vidéos {query.data && <span className="tab-count numeric">{videos.length}</span>}
        </button>
      </div>

      <datalist id="gallery-categories">
        {categories.map((category) => (
          <option key={category} value={category} />
        ))}
      </datalist>

      {query.isPending ? (
        <LoadingBlock rows={5} />
      ) : query.isError ? (
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : tab === 'photos' ? (
        <PhotosTab photos={photos} />
      ) : (
        <VideosTab videos={videos} />
      )}
    </>
  )
}

function PhotosTab({ photos }: { photos: GalleryItem[] }) {
  const config = useConfig()
  const queryClient = useQueryClient()
  const toast = useToast()
  const [uploads, setUploads] = useState<UploadItem[]>([])
  const [editing, setEditing] = useState<GalleryItem | null>(null)
  const busy = uploads.some((item) => item.state === 'waiting' || item.state === 'uploading')

  const patch = (key: string, change: Partial<UploadItem>) =>
    setUploads((current) => current.map((item) => (item.key === key ? { ...item, ...change } : item)))

  const handleFiles = async (files: File[]) => {
    const batch = files.map((file, index) => ({ file, key: `${Date.now()}-${index}-${file.name}` }))
    setUploads((current) => [
      ...current.filter((item) => item.state !== 'done'),
      ...batch.map(({ file, key }) => ({ key, name: file.name, progress: 0, state: 'waiting' as const })),
    ])

    let added = 0
    // One file at a time keeps the server and a mobile connection comfortable.
    for (const { file, key } of batch) {
      if (file.size > config.maxImageSize) {
        patch(key, { state: 'error', message: `Trop lourde (${formatBytes(file.size)}, maximum ${formatBytes(config.maxImageSize)}).` })
        continue
      }
      patch(key, { state: 'uploading' })
      try {
        const media = await uploadFile(file, 'image', { onProgress: (ratio) => patch(key, { progress: ratio }) })
        await api.post('/gallery', { type: 'photo', title: titleFromFile(file.name), url: media.url })
        patch(key, { state: 'done', progress: 1 })
        added += 1
        queryClient.invalidateQueries({ queryKey: ['gallery'] })
      } catch (error) {
        patch(key, { state: 'error', message: errorMessage(error) })
      }
    }
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    if (added) toast.success(`${plural(added, 'photo ajoutée', 'photos ajoutées')} à la galerie.`)
  }

  return (
    <div className="stack-lg">
      <DropZone accept={IMAGE_ACCEPT} multiple onFiles={(files) => void handleFiles(files)} disabled={busy} className="dropzone-wide" label="Ajouter des photos à la galerie">
        <LuImagePlus aria-hidden className="dropzone-icon" />
        <span className="dropzone-title">{busy ? 'Envoi en cours…' : 'Ajouter des photos'}</span>
        <span className="dropzone-hint">
          Glissez plusieurs photos ici ou cliquez pour les choisir. JPEG, PNG ou WebP, {formatBytes(config.maxImageSize)} maximum par photo.
        </span>
      </DropZone>

      {uploads.length > 0 && (
        <ul className="upload-queue" aria-label="Photos en cours d’envoi">
          {uploads.map((item) => (
            <li key={item.key} className={`upload-queue-item is-${item.state}`}>
              <span className="upload-queue-icon">
                {item.state === 'done' ? (
                  <LuCircleCheck aria-hidden />
                ) : item.state === 'error' ? (
                  <LuCircleAlert aria-hidden />
                ) : (
                  <Spinner label="Envoi" />
                )}
              </span>
              <span className="upload-queue-text">
                <span className="upload-queue-name">{item.name}</span>
                {item.state === 'error' && <span className="upload-queue-message">{item.message}</span>}
              </span>
              {item.state === 'done' ? (
                <span className="upload-queue-status">Ajoutée</span>
              ) : item.state === 'error' ? (
                <span className="upload-queue-status">Non ajoutée</span>
              ) : (
                <span className="progress progress-inline" aria-hidden>
                  <span style={{ width: `${Math.round(item.progress * 100)}%` }} />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {photos.length === 0 ? (
        <EmptyState icon={<LuImages aria-hidden />} title="Aucune photo pour l’instant">
          Les photos que vous ajoutez apparaissent dans la galerie du site, des plus récentes aux plus anciennes.
        </EmptyState>
      ) : (
        <>
          <p className="list-count">
            {plural(photos.length, 'photo')}. Les trois premières sont visibles sur la page d’accueil.
          </p>
          <ul className="photo-grid">
            {photos.map((photo) => (
              <li key={photo.id}>
                <button type="button" className="photo-tile" onClick={() => setEditing(photo)} aria-label={`Modifier la photo ${photo.title}`}>
                  <img src={thumbnailUrl(photo.url, config.siteUrl) ?? ''} alt="" loading="lazy" />
                  <span className="photo-tile-caption">
                    <span>{photo.title}</span>
                    {photo.category && <span className="photo-tile-category">{photo.category}</span>}
                  </span>
                  <span className="photo-tile-edit" aria-hidden>
                    <LuPencil />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {editing && <PhotoDialog photo={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

// Toasts sit under an open dialog, so errors that are not tied to a field are shown inside it.
function DialogError({ errors }: { errors: unknown[] }) {
  const error = errors.find((item) => item && !(item instanceof ApiError && Object.keys(item.fields).length > 0))
  if (!error) return null
  return (
    <p className="notice notice-error dialog-error" role="alert">
      {errorMessage(error)}
    </p>
  )
}

function useGalleryMutations(onDone: () => void) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['gallery'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const save = useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: Record<string, unknown> }) =>
      id ? (await api.patch<GalleryItem>(`/gallery/${id}`, payload)).data : (await api.post<GalleryItem>('/gallery', payload)).data,
    onSuccess: (_, variables) => {
      refresh()
      toast.success(variables.id ? 'Modifications enregistrées.' : 'Vidéo ajoutée à la galerie.')
      onDone()
    },
  })

  const remove = useMutation({
    mutationFn: async (item: GalleryItem) => api.delete(`/gallery/${item.id}`),
    onSuccess: (_, item) => {
      refresh()
      toast.success(item.type === 'photo' ? 'Photo supprimée.' : 'Vidéo retirée de la galerie.')
      onDone()
    },
  })

  return { save, remove }
}

function PhotoDialog({ photo, onClose }: { photo: GalleryItem; onClose: () => void }) {
  const config = useConfig()
  const confirm = useConfirm()
  const [title, setTitle] = useState(photo.title)
  const [category, setCategory] = useState(photo.category ?? '')
  const [description, setDescription] = useState(photo.description ?? '')
  const { save, remove } = useGalleryMutations(onClose)
  const fields = save.error instanceof ApiError ? save.error.fields : {}

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const payload = { title: title.trim(), category: category.trim() || null, description: description.trim() || null }
    const stored = { title: photo.title, category: photo.category ?? null, description: photo.description ?? null }
    save.mutate({ id: photo.id, payload: changedFields(payload, stored) })
  }

  const handleDelete = async () => {
    const ok = await confirm({
      title: 'Supprimer cette photo ?',
      message: 'Elle sera retirée de la galerie du site. Cette action est définitive.',
      confirmLabel: 'Supprimer la photo',
      danger: true,
    })
    if (ok) remove.mutate(photo)
  }

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title="Modifier la photo"
      footer={
        <>
          <button type="button" className="btn btn-danger-ghost dialog-footer-start" onClick={handleDelete} disabled={remove.isPending}>
            Supprimer
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" form="photo-form" className="btn btn-primary" disabled={save.isPending}>
            {save.isPending && <Spinner />}
            Enregistrer
          </button>
        </>
      }
    >
      <DialogError errors={[save.error, remove.error]} />
      <form id="photo-form" className="photo-dialog" onSubmit={handleSubmit} noValidate>
        <img src={resolveMediaUrl(photo.url, config.siteUrl) ?? ''} alt="" className="photo-dialog-image" />
        <div className="stack">
          <TextField label="Légende" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} error={fields.title} />
          <TextField
            label="Catégorie"
            optional
            list="gallery-categories"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            maxLength={60}
            error={fields.category}
          />
          <TextAreaField
            label="Description"
            optional
            rows={3}
            maxLength={2000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            error={fields.description}
          />
        </div>
      </form>
    </Dialog>
  )
}

function VideosTab({ videos }: { videos: GalleryItem[] }) {
  const [editing, setEditing] = useState<GalleryItem | 'new' | null>(null)

  return (
    <div className="stack-lg">
      <div className="section-bar">
        <p className="section-bar-text">
          La vidéo la plus récente est mise en avant dans la section « Contenu exclusif » de la page d’accueil.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          <LuPlus aria-hidden /> Ajouter une vidéo
        </button>
      </div>

      {videos.length === 0 ? (
        <EmptyState icon={<LuVideo aria-hidden />} title="Aucune vidéo pour l’instant">
          Ajoutez un lien YouTube : la vidéo sera lue directement sur le site.
        </EmptyState>
      ) : (
        <ul className="list">
          {videos.map((video, index) => {
            const id = youtubeId(video.url)
            return (
              <li key={video.id} className="list-row video-row">
                <div className="video-thumb">{id ? <img src={youtubeThumbnail(id)} alt="" loading="lazy" /> : <LuVideo aria-hidden />}</div>
                <button type="button" className="list-row-main as-button" onClick={() => setEditing(video)}>
                  <span className="list-row-title">
                    {video.title}
                    {index === 0 && <span className="inline-tag inline-tag-gold">En avant</span>}
                  </span>
                  <span className="list-row-meta">{videoMeta(video)}</span>
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(video)}>
                  <LuPencil aria-hidden /> Modifier
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {editing && <VideoDialog video={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function VideoDialog({ video, onClose }: { video: GalleryItem | null; onClose: () => void }) {
  const confirm = useConfirm()
  const [url, setUrl] = useState(video?.url ?? '')
  const [title, setTitle] = useState(video?.title ?? '')
  const [category, setCategory] = useState(video?.category ?? '')
  const [description, setDescription] = useState(video?.description ?? '')
  const [start, setStart] = useState(video?.startTime ? formatDuration(video.startTime) : '')
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({})
  const { save, remove } = useGalleryMutations(onClose)
  const fields = { ...(save.error instanceof ApiError ? save.error.fields : {}), ...localErrors }

  const handleUrl = (value: string) => {
    setUrl(value)
    const fromLink = youtubeStartTime(value)
    if (fromLink && !start) setStart(formatDuration(fromLink))
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const errors: Record<string, string> = {}
    if (!youtubeId(url)) errors.url = 'Collez le lien d’une vidéo YouTube.'
    if (!title.trim()) errors.title = 'Donnez un titre à la vidéo.'
    const startTime = parseDuration(start)
    if (startTime === undefined) errors.startTime = 'Écrivez le moment de départ sous la forme 1:30.'
    setLocalErrors(errors)
    if (Object.keys(errors).length) return

    const payload = {
      url: url.trim(),
      title: title.trim(),
      category: category.trim() || null,
      description: description.trim() || null,
      startTime: startTime ?? null,
    }
    if (!video) {
      save.mutate({ payload: { ...payload, type: 'video' } })
      return
    }
    const stored = {
      url: video.url,
      title: video.title,
      category: video.category ?? null,
      description: video.description ?? null,
      startTime: video.startTime ?? null,
    }
    save.mutate({ id: video.id, payload: changedFields(payload, stored) })
  }

  const handleDelete = async () => {
    const ok = await confirm({
      title: 'Retirer cette vidéo ?',
      message: 'Elle ne sera plus affichée sur le site. La vidéo reste disponible sur YouTube.',
      confirmLabel: 'Retirer la vidéo',
      danger: true,
    })
    if (ok && video) remove.mutate(video)
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={video ? 'Modifier la vidéo' : 'Ajouter une vidéo'}
      footer={
        <>
          {video && (
            <button type="button" className="btn btn-danger-ghost dialog-footer-start" onClick={handleDelete} disabled={remove.isPending}>
              Retirer
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" form="video-form" className="btn btn-primary" disabled={save.isPending}>
            {save.isPending && <Spinner />}
            {video ? 'Enregistrer' : 'Ajouter la vidéo'}
          </button>
        </>
      }
    >
      <DialogError errors={[save.error, remove.error]} />
      <form id="video-form" className="stack" onSubmit={handleSubmit} noValidate>
        <YoutubeField value={url} onChange={handleUrl} error={fields.url} />
        <TextField label="Titre" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} error={fields.title} />
        <TextField
          label="Catégorie"
          optional
          list="gallery-categories"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          maxLength={60}
          error={fields.category}
        />
        <TextField
          label="Démarrer la lecture à"
          optional
          className="input-short numeric"
          placeholder="0:00"
          inputMode="numeric"
          value={start}
          onChange={(event) => setStart(event.target.value)}
          error={fields.startTime}
          hint="Pratique pour passer une introduction."
        />
        <TextAreaField
          label="Description"
          optional
          rows={3}
          maxLength={2000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          error={fields.description}
        />
      </form>
    </Dialog>
  )
}
