import { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { LuTrash2 } from 'react-icons/lu'
import { useConfirm } from '../../components/Dialog'
import { SelectField, TextAreaField, TextField } from '../../components/Field'
import { changedFields, SaveBar, useFormState, useUnsavedChanges } from '../../components/Form'
import { ErrorBlock, LoadingBlock, PageHeader, Panel } from '../../components/Page'
import { useToast } from '../../components/Toast'
import { ImageInput } from '../../components/Upload'
import { api, ApiError, errorMessage } from '../../lib/api'
import { fromDateTimeInput, toDateTimeInput } from '../../lib/format'
import type { Concert, ConcertStatus } from '../../lib/types'

type ConcertForm = {
  title: string
  date: string
  location: string
  description: string
  ticketUrl: string
  image: string | null
  status: ConcertStatus
}

const toForm = (concert?: Concert): ConcertForm => ({
  title: concert?.title ?? '',
  date: toDateTimeInput(concert?.date),
  location: concert?.location ?? '',
  description: concert?.description ?? '',
  ticketUrl: concert?.ticketUrl ?? '',
  image: concert?.image ?? null,
  status: concert?.status ?? 'upcoming',
})

// Same rule as the server: a concert is over twelve hours after it started.
const isOver = (value: string) => Boolean(value) && new Date(value).getTime() < Date.now() - 12 * 3600 * 1000

const toPayload = (form: ConcertForm) => ({
  title: form.title.trim(),
  date: fromDateTimeInput(form.date),
  location: form.location.trim(),
  description: form.description.trim() || null,
  ticketUrl: form.ticketUrl.trim() || null,
  image: form.image,
  status: form.status,
})

export default function ConcertEditorPage({ id }: { id?: string }) {
  const query = useQuery({
    queryKey: ['concert', id],
    queryFn: async () => (await api.get<Concert>(`/concerts/${id}`)).data,
    enabled: Boolean(id),
  })

  if (id && query.isPending) return <LoadingBlock rows={8} />
  if (id && query.isError) {
    return (
      <>
        <PageHeader title="Concert" back={{ to: '/concerts', label: 'Tous les concerts' }} />
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      </>
    )
  }
  return <ConcertEditor concert={query.data} />
}

function ConcertEditor({ concert }: { concert?: Concert }) {
  const isNew = !concert
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const confirm = useConfirm()
  const form = useFormState<ConcertForm>(toForm(concert))
  const { values, set, errors, setErrors } = form
  const { dialog, allowNavigation } = useUnsavedChanges(form.dirty)

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['concerts'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const save = useMutation({
    mutationFn: async (payload: Record<string, unknown>) =>
      isNew ? (await api.post<Concert>('/concerts', payload)).data : (await api.patch<Concert>(`/concerts/${concert!.id}`, payload)).data,
    onSuccess: (saved) => {
      refresh()
      queryClient.setQueryData(['concert', saved.id], saved)
      if (isNew) {
        toast.success('Concert annoncé sur le site.')
        allowNavigation()
        navigate('/concerts')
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
    mutationFn: async () => api.delete(`/concerts/${concert!.id}`),
    onSuccess: () => {
      refresh()
      toast.success('Concert supprimé.')
      allowNavigation()
      navigate('/concerts')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  // The status follows the date: a concert that is over is "past", and moving it to a
  // later date makes it upcoming again.
  const handleDateChange = (value: string) => {
    set('date', value)
    if (!value) return
    if (isOver(value)) set('status', 'past')
    else if (values.status === 'past') set('status', 'upcoming')
  }
  const over = isOver(values.date)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!values.title.trim()) nextErrors.title = 'Donnez un nom au concert.'
    if (!values.date) nextErrors.date = 'Indiquez la date et l’heure.'
    if (!values.location.trim()) nextErrors.location = 'Indiquez le lieu du concert.'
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
      title: `Supprimer « ${concert!.title} » ?`,
      message: 'Le concert sera retiré de l’agenda du site. Cette action est définitive.',
      confirmLabel: 'Supprimer le concert',
      danger: true,
    })
    if (ok) remove.mutate()
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <PageHeader title={isNew ? 'Nouveau concert' : concert.title} back={{ to: '/concerts', label: 'Tous les concerts' }} />

      <div className="editor">
        <div className="editor-main">
          <Panel title="Le concert">
            <div className="stack">
              <TextField
                label="Nom du concert ou de la tournée"
                value={values.title}
                onChange={(event) => set('title', event.target.value)}
                error={errors.title}
                maxLength={200}
                autoFocus={isNew}
              />
              <div className="field-row">
                <TextField
                  label="Date et heure"
                  type="datetime-local"
                  value={values.date}
                  onChange={(event) => handleDateChange(event.target.value)}
                  error={errors.date}
                />
                <TextField
                  label="Lieu"
                  placeholder="Grand Théâtre, Dakar"
                  value={values.location}
                  onChange={(event) => set('location', event.target.value)}
                  error={errors.location}
                  maxLength={200}
                />
              </div>
              <TextAreaField
                label="Présentation"
                optional
                rows={5}
                maxLength={5000}
                value={values.description}
                onChange={(event) => set('description', event.target.value)}
                error={errors.description}
              />
              <TextField
                label="Lien de la billetterie"
                optional
                type="url"
                inputMode="url"
                placeholder="https://"
                value={values.ticketUrl}
                onChange={(event) => set('ticketUrl', event.target.value)}
                error={errors.ticketUrl}
                hint="Affiche un bouton « Acheter un billet » dans l’agenda."
              />
            </div>
          </Panel>
        </div>

        <aside className="editor-side">
          <Panel title="Statut">
            {over ? (
              <p className="muted">Cette date est passée : le concert apparaît dans les dates passées de l’agenda.</p>
            ) : (
              <SelectField
                label="Ce concert est"
                value={values.status === 'live' ? 'live' : 'upcoming'}
                onChange={(event) => set('status', event.target.value as ConcertStatus)}
                error={errors.status}
                hint="Choisissez « En cours » pendant le concert. Il passe tout seul en « Passé » le lendemain."
              >
                <option value="upcoming">À venir</option>
                <option value="live">En cours</option>
              </SelectField>
            )}
          </Panel>
          <Panel title="Affiche">
            <ImageInput
              label="Affiche ou photo"
              shape="portrait"
              value={values.image}
              onChange={(url) => set('image', url)}
              error={errors.image}
            />
          </Panel>
          {!isNew && (
            <Panel title="Suppression" className="panel-danger">
              <button type="button" className="btn btn-danger-ghost" onClick={handleDelete} disabled={remove.isPending}>
                <LuTrash2 aria-hidden /> Supprimer ce concert
              </button>
            </Panel>
          )}
        </aside>
      </div>

      <SaveBar dirty={form.dirty} saving={save.isPending} isNew={isNew} submitLabel={isNew ? 'Annoncer le concert' : 'Enregistrer'} />
      {dialog}
    </form>
  )
}
