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
      className="flex w-full items-center justify-center gap-2 border border-[var(--color-ink)] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors bg-[var(--color-bg)] disabled:opacity-50"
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
    <div className={`border p-4 ${highlighted ? "border-[var(--color-ink)] bg-[#f1efe8]" : "border-[var(--color-line)] bg-[var(--color-bg)]"}`}>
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
  const [assetSearch, setAssetSearch] = useState("");
  const [assetResults, setAssetResults] = useState([]);
  const [selectedAssets, setSelectedAssets] = useState([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!showResolveForm || assetSearch.trim().length < 2) {
      setAssetResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      setSearching(true);
      try {
        const results = await apiFetch(`/assets?search=${encodeURIComponent(assetSearch.trim())}`);
        setAssetResults(results);
      } catch {
        setAssetResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [assetSearch, showResolveForm]);

  function addAsset(asset) {
    if (selectedAssets.some((a) => a.id === asset.id)) return;
    setSelectedAssets((prev) => [...prev, asset]);
    setAssetSearch("");
    setAssetResults([]);
  }

  function removeAsset(assetId) {
    setSelectedAssets((prev) => prev.filter((a) => a.id !== assetId));
  }

  async function changeStatus(status, steps, comment, asset_ids) {
    setUpdating(true);
    setError("");
    try {
      await apiFetch(`/tickets/${ticket.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, steps, comment, asset_ids }),
      });
      onStatusChange(ticket.id, status, steps, comment, selectedAssets);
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
    changeStatus(
      "resolved",
      cleanSteps,
      comment.trim() || null,
      selectedAssets.map((a) => a.id)
    );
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
              className="w-full border border-[var(--color-ink)] bg-[var(--color-bg)] py-2.5 text-[13px] font-semibold"
            >
              Mark as resolved
            </button>
          ) : (
            <form onSubmit={submitResolution} className="border border-[var(--color-line)] p-3 space-y-3 bg-[var(--color-bg)]">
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
                <label className="text-[12px] text-[var(--color-muted)]">
                  Affected assets <span className="opacity-70">(optional — search by name or tag)</span>
                </label>
                <input
                  value={assetSearch}
                  onChange={(e) => setAssetSearch(e.target.value)}
                  placeholder="e.g. LaserJet, or MOICT/IT/2024/00231"
                  className="mt-1 w-full border border-[var(--color-line)] px-2.5 py-1.5 text-[12px]"
                />
                {searching && <p className="mt-1 text-[11px] text-[var(--color-muted)]">Searching…</p>}
                {assetResults.length > 0 && (
                  <div className="mt-1 border border-[var(--color-line)] bg-[var(--color-bg)]">
                    {assetResults.map((asset) => (
                      <button
                        type="button"
                        key={asset.id}
                        onClick={() => addAsset(asset)}
                        className="block w-full border-t border-[var(--color-line)] px-2.5 py-1.5 text-left text-[12px] first:border-t-0 hover:bg-[#f1efe8]"
                      >
                        {asset.name}
                        {asset.asset_tag && <span className="text-[var(--color-muted)]"> · {asset.asset_tag}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {selectedAssets.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedAssets.map((asset) => (
                      <span
                        key={asset.id}
                        className="flex items-center gap-1.5 border border-[var(--color-ink)] px-2 py-1 text-[11px] bg-[var(--color-bg)]"
                      >
                        {asset.name}
                        <button
                          type="button"
                          onClick={() => removeAsset(asset.id)}
                          aria-label={`Remove ${asset.name}`}
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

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
                  className="border border-[var(--color-ink)] px-4 text-[13px] font-semibold bg-[var(--color-bg)]"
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
          {ticket.affected_assets?.length > 0 && (
            <>
              <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#27500a]">Affected assets</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {ticket.affected_assets.map((asset) => (
                  <span key={asset.id} className="border border-[#27500a] px-2 py-0.5 text-[11px] text-[#27500a]">
                    {asset.name}
                  </span>
                ))}
              </div>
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
  const [loadError, setLoadError] = useState("");
  const [userProfile, setUserProfile] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const [t, s, c, me] = await Promise.all([
          apiFetch("/tickets/assigned"),
          apiFetch("/technicians/skills"),
          apiFetch("/skills"),
          apiFetch("/me"),
        ]);
        setTickets(t);
        setSkills(s);
        setCatalog(c);
        setUserProfile(me);
        setIsOnline(me.is_online ?? false);
      } catch (err) {
        setLoadError(err.message ?? "Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const hasTickets = tickets.length > 0;
  const [selectedTicket, setSelectedTicket] = useState(null);

  useEffect(() => {
    const summaryId = selectedId ?? tickets[0]?.id;
    if (!summaryId) {
      setSelectedTicket(null);
      return;
    }
    let cancelled = false;
    apiFetch(`/tickets/${summaryId}`)
      .then((full) => {
        if (!cancelled) setSelectedTicket(full);
      })
      .catch(() => {
        if (!cancelled) setSelectedTicket(tickets.find((t) => t.id === summaryId) ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, tickets]);

  async function toggleOnline() {
    setTogglingOnline(true);
    try {
      const result = await apiFetch("/technicians/me/availability", {
        method: "PATCH",
        body: JSON.stringify({ is_online: !isOnline }),
      });
      setIsOnline(result.is_online);
    } catch {
      // leave isOnline unchanged on failure
    } finally {
      setTogglingOnline(false);
    }
  }

  function handleStatusChange(ticketId, status, steps, comment, affected_assets) {
    const merge = (t) => ({
      ...t,
      status,
      resolution_steps: steps ? steps.map((description, i) => ({ step_number: i + 1, description })) : t.resolution_steps,
      resolution_notes: comment !== undefined ? comment : t.resolution_notes,
      affected_assets: affected_assets ?? t.affected_assets,
    });
    setTickets((prev) => prev.map((t) => (t.id === ticketId ? merge(t) : t)));
    setSelectedTicket((prev) => (prev && prev.id === ticketId ? merge(prev) : prev));
  }

  async function handleAddSkill(newSkill) {
    try {
      await apiFetch("/technicians/skills", {
        method: "POST",
        body: JSON.stringify({ skill_id: newSkill.skill_id, level: newSkill.level }),
      });
      setSkills((prev) => [...prev, newSkill]);
    } catch (err) {
      setLoadError(err.message ?? "Failed to save skill");
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-[1000px] px-6 py-8 text-[13px] text-[var(--color-muted)]">Loading…</div>;
  }

  const techName = userProfile?.name || "Technician";

  return (
    <div className="flex flex-col md:flex-row min-h-screen w-full bg-[#FAF9F6]">
      {/* Sidebar Section */}
      <aside className="w-full md:w-[280px] border-b md:border-b-0 md:border-r border-[var(--color-line)] p-6 flex flex-col gap-6 bg-[#F4F1EA]">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--color-muted)]">Logged In As</p>
          <h2 className="text-[16px] font-bold mt-1 text-[var(--color-ink)]">Welcome, {techName}</h2>
        </div>

        <div className="w-full">
          <AvailabilityToggle isOnline={isOnline} onToggle={toggleOnline} busy={togglingOnline} />
        </div>

        <hr className="border-[var(--color-line)]" />

        <div className="flex-1">
          <SkillsPanel skills={skills} catalog={catalog} highlighted={!hasTickets} onAddSkill={handleAddSkill} />
        </div>
      </aside>

      {/* Main Content Dashboard Area */}
      <main className="flex-1 px-6 py-8 max-w-[800px]">
        <div className="mb-6">
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--color-ink)]">
            {hasTickets ? "My queue" : "Dashboard Queue"}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--color-muted)]">
            {hasTickets
              ? "One place for everything assigned to you."
              : "Go online in your sidebar setup to start receiving ticket requests matching your profiles."}
          </p>
        </div>

        {loadError && (
          <p className="mb-4 border border-[#a32d2d] bg-[#fbeaea] px-3 py-2 text-[12px] text-[#a32d2d]">{loadError}</p>
        )}

        {!hasTickets && (
          <div className="border border-[var(--color-line)] p-8 text-center bg-[var(--color-bg)]">
            <p className="text-[14px] font-semibold">No tickets assigned yet</p>
            <p className="mt-1 text-[12px] text-[var(--color-muted)]">
              Tickets matching your skill categories will show up here as soon as they are assigned.
            </p>
          </div>
        )}

        {hasTickets && (
          <div className="grid grid-cols-1 border border-[var(--color-ink)] md:grid-cols-[200px_1fr] bg-[var(--color-bg)]">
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
            {selectedTicket ? (
              <TicketDetail key={selectedTicket.id} ticket={selectedTicket} onStatusChange={handleStatusChange} />
            ) : (
              <p className="p-5 text-[12px] text-[var(--color-muted)]">Loading ticket…</p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}