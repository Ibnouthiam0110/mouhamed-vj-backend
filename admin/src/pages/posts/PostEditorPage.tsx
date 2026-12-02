import { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { LuTrash2 } from 'react-icons/lu'
import { useConfirm } from '../../components/Dialog'
import { Switch, TextAreaField, TextField } from '../../components/Field'
import { changedFields, SaveBar, useFormState, useUnsavedChanges } from '../../components/Form'
import { ErrorBlock, LoadingBlock, PageHeader, Panel, StatusBadge } from '../../components/Page'
import { useToast } from '../../components/Toast'
import { ImageInput } from '../../components/Upload'
import { api, ApiError, errorMessage } from '../../lib/api'
import { toDateInput } from '../../lib/format'
import type { Post } from '../../lib/types'

type PostForm = {
  title: string
  excerpt: string
  content: string
  featuredImage: string | null
  published: boolean
  publishedAt: string
}

const toForm = (post?: Post): PostForm => ({
  title: post?.title ?? '',
  excerpt: post?.excerpt ?? '',
  content: post?.content ?? '',
  featuredImage: post?.featuredImage ?? null,
  published: post?.published ?? true,
  publishedAt: toDateInput(post?.publishedAt),
})

const toPayload = (form: PostForm) => ({
  title: form.title.trim(),
  excerpt: form.excerpt.trim() || null,
  content: form.content.trim(),
  featuredImage: form.featuredImage,
  published: form.published,
  publishedAt: form.publishedAt || null,
})

export default function PostEditorPage({ id }: { id?: string }) {
  const query = useQuery({
    queryKey: ['post', id],
    queryFn: async () => (await api.get<Post>(`/blog/${id}`)).data,
    enabled: Boolean(id),
  })

  if (id && query.isPending) return <LoadingBlock rows={8} />
  if (id && query.isError) {
    return (
      <>
        <PageHeader title="Actualité" back={{ to: '/actualites', label: 'Toutes les actualités' }} />
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      </>
    )
  }
  return <PostEditor post={query.data} />
}

function PostEditor({ post }: { post?: Post }) {
  const isNew = !post
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const confirm = useConfirm()
  const form = useFormState<PostForm>(toForm(post))
  const { values, set, errors, setErrors } = form
  const { dialog, allowNavigation } = useUnsavedChanges(form.dirty)

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['posts'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const save = useMutation({
    mutationFn: async (payload: Record<string, unknown>) =>
      isNew ? (await api.post<Post>('/blog', payload)).data : (await api.patch<Post>(`/blog/${post!.id}`, payload)).data,
    onSuccess: (saved) => {
      refresh()
      queryClient.setQueryData(['post', saved.id], saved)
      if (isNew) {
        toast.success(saved.published ? 'Actualité publiée.' : 'Brouillon enregistré.')
        allowNavigation()
        navigate('/actualites')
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
    mutationFn: async () => api.delete(`/blog/${post!.id}`),
    onSuccess: () => {
      refresh()
      toast.success('Actualité supprimée.')
      allowNavigation()
      navigate('/actualites')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!values.title.trim()) nextErrors.title = 'Le titre de l’actualité est obligatoire.'
    if (!values.content.trim()) nextErrors.content = 'Écrivez le texte de l’actualité.'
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
      title: `Supprimer « ${post!.title} » ?`,
      message: 'L’actualité sera retirée du site. Cette action est définitive.',
      confirmLabel: 'Supprimer l’actualité',
      danger: true,
    })
    if (ok) remove.mutate()
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <PageHeader
        title={isNew ? 'Nouvelle actualité' : post.title}
        back={{ to: '/actualites', label: 'Toutes les actualités' }}
        status={!isNew && <StatusBadge published={post.published} liveLabel="Publiée" />}
      />

      <div className="editor">
        <div className="editor-main">
          <Panel>
            <div className="stack">
              <TextField
                label="Titre"
                value={values.title}
                onChange={(event) => set('title', event.target.value)}
                error={errors.title}
                maxLength={200}
                autoFocus={isNew}
              />
              <TextAreaField
                label="Résumé"
                optional
                rows={2}
                maxLength={1000}
                value={values.excerpt}
                onChange={(event) => set('excerpt', event.target.value)}
                error={errors.excerpt}
                hint="Une ou deux phrases affichées sous le titre dans la liste des actualités."
              />
              <TextAreaField
                label="Texte"
                rows={14}
                maxLength={100000}
                value={values.content}
                onChange={(event) => set('content', event.target.value)}
                error={errors.content}
                className="textarea-tall"
              />
            </div>
          </Panel>
        </div>

        <aside className="editor-side">
          <Panel title="Publication">
            <div className="stack">
              <Switch
                checked={values.published}
                onChange={(checked) => set('published', checked)}
                label="Publier sur le site"
                description={values.published ? 'Visible dans les actualités.' : 'Brouillon : invisible pour les visiteurs.'}
              />
              <TextField
                label="Date de publication"
                optional
                type="date"
                value={values.publishedAt}
                onChange={(event) => set('publishedAt', event.target.value)}
                error={errors.publishedAt}
                hint="Laissez vide pour utiliser la date du jour."
              />
            </div>
          </Panel>
          <Panel title="Image">
            <ImageInput
              label="Image de l’actualité"
              shape="landscape"
              value={values.featuredImage}
              onChange={(url) => set('featuredImage', url)}
              error={errors.featuredImage}
            />
          </Panel>
          {!isNew && (
            <Panel title="Suppression" className="panel-danger">
              <button type="button" className="btn btn-danger-ghost" onClick={handleDelete} disabled={remove.isPending}>
                <LuTrash2 aria-hidden /> Supprimer l’actualité
              </button>
            </Panel>
          )}
        </aside>
      </div>

      <SaveBar
        dirty={form.dirty}
        saving={save.isPending}
        isNew={isNew}
        submitLabel={isNew ? (values.published ? 'Publier' : 'Enregistrer le brouillon') : 'Enregistrer'}
      />
      {dialog}
    </form>
  )
}
