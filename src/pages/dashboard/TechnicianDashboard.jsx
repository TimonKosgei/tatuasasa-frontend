import { useState, useEffect } from "react";
import { apiFetch } from "../../config/api";

/*
  Tatua Sasa — Technician Dashboard
  ----------------------------------
  Corrected from an earlier draft that was mislabeled "SupervisorDashboard" —
  everything here (accepting jobs, working a ticket, marking resolved) is
  technician-facing, not supervisor-facing.

  Status vocabulary matches the real ticket_status enum:
    open -> assigned -> in_progress -> resolved (closed is supervisor-only)
  "Rejected" and "escalated" from the earlier draft aren't real statuses yet —
  removed rather than left implying capability the backend doesn't have.

  Live chat and "Ask Tatua Sasa AI" are real planned features, not scrapped —
  they're intentionally left visible but inert (disabled, "Coming soon") so the
  UI doesn't promise something that silently does nothing when clicked.

  What IS real and wired in this version: when a technician marks a ticket
  resolved, they must record the steps they took and a comment. This is
  stored in tickets.resolution_notes — the intended source data for training
  an AI assistant later, so it's worth capturing accurately now even before
  anything reads it back.
*/

const STATUS_LABEL = {
  assigned: "Awaiting you to start",
  in_progress: "In progress",
  resolved: "Resolved",
};

const STATUS_CLASSES = {
  assigned: "bg-[#faeeda] text-[#854f0b]",
  in_progress: "bg-[#e6f1fb] text-[#185fa5]",
  resolved: "bg-[#eaf3de] text-[#27500a]",
};

function AvailabilityToggle({ isOnline, onToggle, busy }) {
  return (
    <button
      onClick={onToggle}
      disabled={busy}
      aria-pressed={isOnline}
      className="flex items-center gap-2 border border-[var(--color-ink)] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
    >
      <span
        className={`inline-block h-2 w-2 rounded-full transition-colors ${
          isOnline ? "bg-[#27500a]" : "bg-[var(--color-muted)]"
        }`}
      />
      {isOnline ? "Online" : "Offline"}
    </button>
  );
}

function SkillsPanel({ skills, catalog, onAddSkill, highlighted }) {
  const [showPicker, setShowPicker] = useState(false);
  const [skillId, setSkillId] = useState("");
  const [level, setLevel] = useState(2);

  const usedIds = skills.map((s) => s.skill_id);
  const available = catalog.filter((s) => !usedIds.includes(s.id));

  const addSkill = () => {
    if (!skillId) return;
    const skill = catalog.find((s) => s.id === Number(skillId));
    onAddSkill({ skill_id: skill.id, name: skill.name, category: skill.category, level });
    setSkillId("");
    setLevel(2);
    setShowPicker(false);
  };

  return (
    <div className={`border p-4 ${highlighted ? "border-[var(--color-ink)] bg-[#f1efe8]" : "border-[var(--color-line)]"}`}>
      <div className="flex items-center justify-between">
        <p className="text-[14px] font-semibold">Your skills</p>
        <button onClick={() => setShowPicker(true)} className="text-[12px] font-semibold underline underline-offset-2">
          + Add skill
        </button>
      </div>

      <div className="mt-2.5">
        {skills.length === 0 ? (
          <p className="text-[12px] text-[var(--color-muted)]">
            No skills added yet. Add at least one to start receiving tickets.
          </p>
        ) : (
          <table className="w-full text-[12px]">
            <tbody>
              {skills.map((s) => (
                <tr key={s.skill_id}>
                  <td className="border-t border-[var(--color-line)] py-1.5">{s.name}</td>
                  <td className="border-t border-[var(--color-line)] py-1.5 text-right text-[var(--color-muted)]">
                    {"●".repeat(s.level)}{"○".repeat(3 - s.level)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showPicker && (
        <div className="mt-2.5 flex flex-col gap-2">
          <select value={skillId} onChange={(e) => setSkillId(e.target.value)} className="border border-[var(--color-line)] px-2.5 py-1.5 text-[12px]">
            <option value="" disabled>Choose a skill…</option>
            {available.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-[var(--color-muted)]">Proficiency</span>
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setLevel(n)}
                className={`h-3.5 w-3.5 rounded-full border border-[var(--color-ink)] ${n <= level ? "bg-[var(--color-ink)]" : "bg-transparent"}`}
                aria-label={`Set proficiency to ${n}`}
              />
            ))}
          </div>
          <button onClick={addSkill} className="border border-[var(--color-ink)] bg-[var(--color-ink)] px-3 py-1.5 text-[12px] font-semibold text-[var(--color-bg)]">
            Save
          </button>
        </div>
      )}
    </div>
  );
}

function InertFeatureBanner({ label }) {
  return (
    <div className="flex w-full items-center gap-2 bg-[#f1efe8] px-3 py-2.5 opacity-70 cursor-not-allowed">
      <span className="flex-1 text-[12px] text-[var(--color-muted)]">{label}</span>
      <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">Coming soon</span>
    </div>
  );
}

function TicketDetail({ ticket, onStatusChange }) {
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const [showResolveForm, setShowResolveForm] = useState(false);
  const [steps, setSteps] = useState([""]);
  const [comment, setComment] = useState("");

  async function changeStatus(status, steps, comment) {
    setUpdating(true);
    setError("");
    try {
      await apiFetch(`/tickets/${ticket.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, steps, comment }),
      });
      onStatusChange(ticket.id, status, steps, comment);
      setShowResolveForm(false);
    } catch (err) {
      setError(err.message ?? "Failed to update ticket");
    } finally {
      setUpdating(false);
    }
  }

  function submitResolution(e) {
    e.preventDefault();
    const cleanSteps = steps.map((s) => s.trim()).filter(Boolean);
    if (cleanSteps.length === 0) {
      setError("Add at least one step describing how this was fixed.");
      return;
    }
    changeStatus("resolved", cleanSteps, comment.trim() || null);
  }

  return (
    <div className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[16px] font-semibold">{ticket.title}</p>
          <p className="mt-1 text-[12px] text-[var(--color-muted)]">
            Ticket #{ticket.id} · {ticket.location_building ?? "Location not specified"}
            {ticket.location_room ? `, ${ticket.location_room}` : ""}
          </p>
        </div>
        <span className={`px-3 py-1 text-[12px] font-medium ${STATUS_CLASSES[ticket.status] ?? "bg-[#f1efe8] text-[var(--color-muted)]"}`}>
          {STATUS_LABEL[ticket.status] ?? ticket.status}
        </span>
      </div>

      <div className="mt-4 bg-[#f7f7f7] p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">Description</p>
        <p className="mt-1.5 text-[13px] text-[var(--color-muted)]">{ticket.description || "No description provided."}</p>
      </div>

      {ticket.status === "assigned" && (
        <button
          onClick={() => changeStatus("in_progress")}
          disabled={updating}
          className="mt-4 w-full border border-[var(--color-ink)] bg-[var(--color-ink)] py-2.5 text-[13px] font-semibold text-[var(--color-bg)] disabled:opacity-50"
        >
          {updating ? "Starting…" : "Start work"}
        </button>
      )}

      {ticket.status === "in_progress" && (
        <div className="mt-4 space-y-3">
          <InertFeatureBanner label={`Live chat with ${ticket.submitted_by_name ?? "the person who filed this"}`} />
          <InertFeatureBanner label="Ask Tatua Sasa AI for suggested fixes" />

          {!showResolveForm ? (
            <button
              onClick={() => setShowResolveForm(true)}
              className="w-full border border-[var(--color-ink)] py-2.5 text-[13px] font-semibold"
            >
              Mark as resolved
            </button>
          ) : (
            <form onSubmit={submitResolution} className="border border-[var(--color-line)] p-3 space-y-3">
              <div>
                <p className="text-[13px] font-semibold">How did you fix this?</p>
                <p className="text-[12px] text-[var(--color-muted)]">
                  Recorded per ticket to help train the support assistant later — be specific.
                </p>
              </div>

              {steps.map((step, i) => (
                <div key={i} className="flex gap-2">
                  <span className="pt-1.5 text-[12px] text-[var(--color-muted)]">{i + 1}.</span>
                  <input
                    value={step}
                    onChange={(e) => {
                      const next = [...steps];
                      next[i] = e.target.value;
                      setSteps(next);
                    }}
                    placeholder="e.g. Replaced the fuser unit"
                    className="flex-1 border border-[var(--color-line)] px-2.5 py-1.5 text-[12px]"
                  />
                  {steps.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSteps(steps.filter((_, idx) => idx !== i))}
                      className="text-[12px] text-[var(--color-muted)]"
                      aria-label="Remove step"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => setSteps([...steps, ""])}
                className="text-[12px] font-semibold underline underline-offset-2"
              >
                + Add another step
              </button>

              <div>
                <label className="text-[12px] text-[var(--color-muted)]">Additional comment (optional)</label>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={2}
                  placeholder="Anything else worth noting — root cause, follow-up needed, etc."
                  className="mt-1 w-full border border-[var(--color-line)] p-2 text-[12px]"
                />
              </div>

              {error && <p className="text-[12px] text-[#a32d2d]">{error}</p>}

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={updating}
                  className="flex-1 border border-[var(--color-ink)] bg-[var(--color-ink)] py-2 text-[13px] font-semibold text-[var(--color-bg)] disabled:opacity-50"
                >
                  {updating ? "Saving…" : "Confirm resolved"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowResolveForm(false)}
                  className="border border-[var(--color-ink)] px-4 text-[13px] font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {ticket.status === "resolved" && (ticket.resolution_steps?.length > 0 || ticket.resolution_notes) && (
        <div className="mt-4 bg-[#eaf3de] p-3">
          {ticket.resolution_steps?.length > 0 && (
            <>
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#27500a]">Steps taken</p>
              <ol className="mt-1.5 list-decimal pl-4 text-[13px] text-[#27500a] space-y-0.5">
                {ticket.resolution_steps.map((s) => (
                  <li key={s.step_number}>{s.description}</li>
                ))}
              </ol>
            </>
          )}
          {ticket.resolution_notes && (
            <>
              <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#27500a]">Comment</p>
              <p className="mt-1.5 text-[13px] text-[#27500a]">{ticket.resolution_notes}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function TechnicianDashboard() {
  const [tickets, setTickets] = useState([]);
  const [skills, setSkills] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [isOnline, setIsOnline] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [t, s, c, me] = await Promise.all([
          apiFetch('/tickets/assigned'),
          apiFetch('/technicians/application'),
          apiFetch('/skills'),
          {
      id: "b1111111-1111-1111-1111-111111111111",
      name: "Brian Mwangi",
      email: "brian.mwangi@tatuasasa.dev",
      role: "technician"
    }
        ]);
        setTickets(t); 
        setSkills(s.skills || []); 
        setCatalog(c); 
        setIsOnline(me.is_online);
      } catch (err) {
        console.error("Failed to load dashboard data", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const hasTickets = tickets.length > 0;
  const selectedTicket = tickets.find((t) => t.id === selectedId) || tickets[0];

  async function toggleOnline() {
    setTogglingOnline(true);
    try {
      await apiFetch('/technicians/me/availability', {
        method: 'PATCH', 
        body: JSON.stringify({ is_online: !isOnline }),
      });
      setIsOnline((v) => !v);
    } catch (err) {
      console.error("Failed to toggle status", err);
    } finally {
      setTogglingOnline(false);
    }
  }

  function handleStatusChange(ticketId, status, steps, comment) {
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              status,
              resolution_steps: steps
                ? steps.map((description, i) => ({ step_number: i + 1, description }))
                : t.resolution_steps,
              resolution_notes: comment !== undefined ? comment : t.resolution_notes,
            }
          : t
      )
    );
  }

  async function handleAddSkill(newSkill) {
    try {
      await apiFetch('/technicians/skills', { 
        method: 'POST', 
        body: JSON.stringify(newSkill) 
      });
      setSkills((prev) => [...prev, newSkill]);
    } catch (err) {
      console.error("Failed to add skill", err);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-[1000px] px-6 py-8 text-[13px] text-[var(--color-muted)]">Loading…</div>;
  }

  return (
    <article className="mx-auto max-w-[1000px] px-6 py-8">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">
            {hasTickets ? "My queue" : "Welcome"}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--color-muted)]">
            {hasTickets
              ? "One place for everything assigned to you."
              : "Add your skills below and go online to start receiving tickets."}
          </p>
        </div>
        <AvailabilityToggle isOnline={isOnline} onToggle={toggleOnline} busy={togglingOnline} />
      </div>

      {!hasTickets && (
        <div className="border border-[var(--color-line)] p-8 text-center">
          <p className="text-[14px] font-semibold">No tickets assigned yet</p>
          <p className="mt-1 text-[12px] text-[var(--color-muted)]">
            Tickets matching your skills will show up here once you're online.
          </p>
        </div>
      )}

      {hasTickets && (
        <div className="grid grid-cols-1 border border-[var(--color-ink)] md:grid-cols-[200px_1fr]">
          <div className="border-b border-[var(--color-ink)] md:border-b-0 md:border-r">
            <p className="px-3.5 pb-2 pt-3 text-[12px] text-[var(--color-muted)]">Assigned tickets</p>
            {tickets.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedId(t.id)}
                className={`block w-full border-t border-[var(--color-line)] px-3.5 py-3 text-left text-[13px] font-semibold ${
                  t.id === selectedTicket?.id ? "bg-[#f1efe8]" : "bg-transparent"
                }`}
              >
                {t.title}
              </button>
            ))}
          </div>
          <TicketDetail key={selectedTicket.id} ticket={selectedTicket} onStatusChange={handleStatusChange} />
        </div>
      )}

      <div className="mt-4">
        <SkillsPanel skills={skills} catalog={catalog} highlighted={!hasTickets} onAddSkill={handleAddSkill} />
      </div>
    </article>
  );
}