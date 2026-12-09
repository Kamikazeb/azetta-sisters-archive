import { defineRouteConfig } from "@medusajs/admin-sdk"
import { ChatBubbleLeftRight } from "@medusajs/icons"
import { Badge, Button, Container, Heading, Table, Tabs, Text } from "@medusajs/ui"
import { Fragment, useCallback, useEffect, useState } from "react"

type Message = {
  id: string
  kind: string
  name: string
  email: string
  phone: string | null
  body: string
  fields: Record<string, string> | null
  locale: string | null
  page_url: string | null
  status: "new" | "read" | "answered" | "archived"
  created_at: string
}

const KINDS = [
  { value: "contact,bespoke", label: "Messages" },
  { value: "bespoke", label: "Sur-mesure" },
  { value: "newsletter", label: "Newsletter" },
]
const STATUS_COLOR = { new: "orange", read: "grey", answered: "green", archived: "grey" } as const
const STATUS_LABEL = { new: "Nouveau", read: "Lu", answered: "Répondu", archived: "Archivé" }

const MessagesPage = () => {
  const [kind, setKind] = useState(KINDS[0].value)
  const [messages, setMessages] = useState<Message[]>([])
  const [count, setCount] = useState(0)
  const [offset, setOffset] = useState(0)
  const [open, setOpen] = useState<string | null>(null)
  const limit = 50

  const load = useCallback(async () => {
    const res = await fetch(`/admin/contact-messages?kind=${kind}&limit=${limit}&offset=${offset}`, { credentials: "include" })
    const json = await res.json()
    setMessages(json.messages ?? [])
    setCount(json.count ?? 0)
  }, [kind, offset])
  useEffect(() => {
    load()
  }, [load])

  const setStatus = async (id: string, status: Message["status"]) => {
    await fetch(`/admin/contact-messages/${id}`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    })
    load()
  }
  const toggle = (m: Message) => {
    setOpen(open === m.id ? null : m.id)
    if (m.status === "new" && m.kind !== "newsletter") setStatus(m.id, "read")
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading>Messages</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Formulaires de contact, demandes sur-mesure et inscriptions à la newsletter du site.
          </Text>
        </div>
        <Button variant="secondary" size="small" asChild>
          <a href={`/admin/contact-messages?kind=${kind}&format=csv`}>Exporter (CSV)</a>
        </Button>
      </div>
      <div className="px-6 py-3">
        <Tabs value={kind} onValueChange={(v) => (setKind(v), setOffset(0), setOpen(null))}>
          <Tabs.List>
            {KINDS.map((k) => (
              <Tabs.Trigger key={k.value} value={k.value}>
                {k.label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </Tabs>
      </div>
      <Table>
        <Table.Header>
          <Table.Row>
            <Table.HeaderCell>Date</Table.HeaderCell>
            <Table.HeaderCell>Nom</Table.HeaderCell>
            <Table.HeaderCell>E-mail</Table.HeaderCell>
            <Table.HeaderCell>Type</Table.HeaderCell>
            <Table.HeaderCell>Statut</Table.HeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {messages.map((m) => (
            <Fragment key={m.id}>
              <Table.Row className="cursor-pointer" onClick={() => toggle(m)}>
                <Table.Cell>{new Date(m.created_at).toLocaleString("fr-FR")}</Table.Cell>
                <Table.Cell>{m.name}</Table.Cell>
                <Table.Cell>{m.email}</Table.Cell>
                <Table.Cell>{m.kind === "bespoke" ? "Sur-mesure" : m.kind === "newsletter" ? "Newsletter" : "Contact"}</Table.Cell>
                <Table.Cell>
                  <Badge size="2xsmall" color={STATUS_COLOR[m.status]}>
                    {STATUS_LABEL[m.status]}
                  </Badge>
                </Table.Cell>
              </Table.Row>
              {open === m.id && m.kind !== "newsletter" && (
                <Table.Row>
                  <td colSpan={5} className="whitespace-normal px-6 py-4">
                    <div className="flex flex-col gap-y-3">
                      {m.phone && <Text size="small">Téléphone : {m.phone}</Text>}
                      {Object.entries(m.fields ?? {}).map(([k, v]) => (
                        <Text size="small" key={k}>
                          {k} : {v}
                        </Text>
                      ))}
                      <Text className="whitespace-pre-wrap">{m.body}</Text>
                      <Text size="xsmall" className="text-ui-fg-subtle">
                        {m.locale} · {m.page_url}
                      </Text>
                      <div className="flex gap-x-2">
                        <Button size="small" asChild>
                          <a href={`mailto:${m.email}?subject=${encodeURIComponent("Tarakna Sisters")}`} onClick={() => setStatus(m.id, "answered")}>
                            Répondre par e-mail
                          </a>
                        </Button>
                        <Button size="small" variant="secondary" onClick={() => setStatus(m.id, "archived")}>
                          Archiver
                        </Button>
                      </div>
                    </div>
                  </td>
                </Table.Row>
              )}
            </Fragment>
          ))}
        </Table.Body>
      </Table>
      <Table.Pagination
        count={count}
        pageSize={limit}
        pageIndex={Math.floor(offset / limit)}
        pageCount={Math.max(1, Math.ceil(count / limit))}
        canPreviousPage={offset > 0}
        canNextPage={offset + limit < count}
        previousPage={() => setOffset(Math.max(0, offset - limit))}
        nextPage={() => setOffset(offset + limit)}
      />
    </Container>
  )
}

export const config = defineRouteConfig({ label: "Messages", icon: ChatBubbleLeftRight })

export default MessagesPage
