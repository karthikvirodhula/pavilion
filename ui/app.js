/**
 * Pavilion — Leads Dashboard
 * Client-side JS that fetches from the FastAPI backend and renders the leads table.
 */

(() => {
    "use strict";

    // ── Config ──────────────────────────────────────────────────
    const API_BASE = "http://localhost:8000";

    // ── DOM refs ────────────────────────────────────────────────
    const $tbody        = document.getElementById("leads-tbody");
    const $table        = document.getElementById("leads-table");
    const $emptyState   = document.getElementById("empty-state");
    const $loadingState = document.getElementById("loading-state");
    const $searchInput  = document.getElementById("search-input");
    const $customRange  = document.getElementById("custom-range");
    const $fromDate     = document.getElementById("from-date");
    const $toDate       = document.getElementById("to-date");
    const $btnApply     = document.getElementById("btn-apply-range");
    const $btnRefresh   = document.getElementById("btn-refresh");
    const $lastUpdated  = document.getElementById("last-updated");
    const $modalOverlay = document.getElementById("modal-overlay");
    const $modalClose   = document.getElementById("modal-close");
    const $modalTitle   = document.getElementById("modal-title");
    const $modalBody    = document.getElementById("modal-body");
    const $pageSubtitle = document.getElementById("page-subtitle");
    const $statusDot    = document.getElementById("status-dot");
    const $statusLabel  = document.getElementById("status-label");
    const $toast        = document.getElementById("toast-notification");
    const $toastMsg     = document.getElementById("toast-message");

    // Stats
    const $statTotal   = document.getElementById("stat-total-value");
    const $statCalled  = document.getElementById("stat-called-value");
    const $statBudget  = document.getElementById("stat-budget-value");
    const $statCredits = document.getElementById("stat-credits-value");

    // ── State ───────────────────────────────────────────────────
    let leads        = [];
    let activePeriod = "last_24h";

    // ── Avatar color pool ───────────────────────────────────────
    const AVATAR_COLORS = [
        "#6366f1", "#8b5cf6", "#ec4899", "#f43f5e",
        "#f59e0b", "#16a34a", "#06b6d4", "#3b82f6",
    ];

    function avatarColor(name) {
        let hash = 0;
        for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
        return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
    }

    function initials(name) {
        if (!name || name === "Unknown") return "?";
        const parts = name.trim().split(/\s+/);
        return parts.length >= 2
            ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
            : name.slice(0, 2).toUpperCase();
    }

    // ── Formatting helpers ──────────────────────────────────────
    function formatCurrency(val) {
        if (val == null) return "—";
        return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(val);
    }

    function formatBudgetDisplay(val) {
        if (val == null || val === "") return "—";
        const parsed = Number(val);
        if (!isNaN(parsed) && String(val).trim() !== "") {
            return formatCurrency(parsed);
        }
        return String(val);
    }

    function formatDuration(secs) {
        if (secs == null) return "—";
        if (secs < 60) return `${secs}s`;
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return s > 0 ? `${m}m ${s}s` : `${m}m`;
    }

    function formatCredits(val) {
        if (val == null) return "—";
        return val.toLocaleString();
    }

    function relativeTime(dateStr) {
        if (!dateStr) return "—";
        const d = new Date(dateStr);
        const diff = (Date.now() - d.getTime()) / 1000;
        if (diff < 60)   return "Just now";
        if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
        return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    }

    function fullDateTime(dateStr) {
        if (!dateStr) return "—";
        return new Date(dateStr).toLocaleString("en-US", {
            month: "short", day: "numeric", year: "numeric",
            hour: "2-digit", minute: "2-digit",
        });
    }

    function showToast(message) {
        $toastMsg.textContent = message;
        $toast.classList.add("show");
        setTimeout(() => {
            $toast.classList.remove("show");
        }, 3000);
    }

    async function updateCalledStatus(phoneNumber, newStatus) {
        try {
            const res = await fetch(`${API_BASE}/leads/called`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    phone_number: phoneNumber,
                    called: newStatus
                })
            });
            if (!res.ok) throw new Error("Failed to update status");
            
            // Update local state
            const lead = leads.find(l => l.phone_number === phoneNumber);
            if (lead) {
                lead.called = newStatus;
                lead.updated_at = new Date().toISOString();
            }
            updateStats();
            showToast(`Status updated to ${newStatus || "None"}`);
            
            // Sync any other select on the screen (e.g. if the modal is open or table row)
            document.querySelectorAll(`.called-select[data-phone="${phoneNumber}"]`).forEach(select => {
                select.value = newStatus;
                select.dataset.value = newStatus;
            });
        } catch (err) {
            console.error("Error updating status:", err);
            showToast("Failed to update status");
            // Reload to revert UI state
            fetchLeads();
        }
    }

    // ── API ─────────────────────────────────────────────────────
    async function fetchLeads() {
        showLoading(true);
        try {
            let url = `${API_BASE}/dashboard/leads?period=${activePeriod}&limit=200`;

            if (activePeriod === "custom") {
                if ($fromDate.value) url += `&from_date=${$fromDate.value}T00:00:00Z`;
                if ($toDate.value)   url += `&to_date=${$toDate.value}T23:59:59Z`;
            }

            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            leads = await res.json();
            setAPIStatus(true);
            updateStats();
            renderTable(filteredLeads());
            updateLastUpdated();
        } catch (err) {
            console.error("Failed to fetch leads:", err);
            setAPIStatus(false);
            leads = [];
            updateStats();
            renderTable([]);
        } finally {
            showLoading(false);
        }
    }

    // ── Rendering ───────────────────────────────────────────────
    function renderTable(data) {
        $tbody.innerHTML = "";

        if (data.length === 0) {
            $table.style.display = "none";
            $emptyState.style.display = "flex";
            return;
        }

        $table.style.display = "table";
        $emptyState.style.display = "none";

        data.forEach((lead, i) => {
            const tr = document.createElement("tr");
            tr.style.animationDelay = `${i * 0.02}s`;
            tr.addEventListener("click", (e) => {
                if (e.target.closest(".called-select")) return;
                openModal(lead);
            });

            const name = lead.name || "Unknown";
            const color = avatarColor(name);
            const budgetBadge = lead.budget != null
                ? `<span class="badge badge--green">${escapeHtml(String(lead.budget))}</span>`
                : `<span class="badge badge--muted">—</span>`;
            const timelineBadge = lead.timeline
                ? `<span class="badge badge--amber">${escapeHtml(lead.timeline)}</span>`
                : `<span class="badge badge--muted">—</span>`;
            const calledStatus = lead.called || "";
            const calledSelect = `
                <select class="called-select" data-value="${escapeHtml(calledStatus)}" data-phone="${escapeHtml(lead.phone_number)}">
                    <option value="" ${calledStatus === "" ? "selected" : ""}>Not Called</option>
                    <option value="Called" ${calledStatus === "Called" ? "selected" : ""}>Called</option>
                    <option value="No Answer" ${calledStatus === "No Answer" ? "selected" : ""}>No Answer</option>
                    <option value="Follow Up" ${calledStatus === "Follow Up" ? "selected" : ""}>Follow Up</option>
                    <option value="Busy" ${calledStatus === "Busy" ? "selected" : ""}>Busy</option>
                </select>
            `;

            tr.innerHTML = `
                <td>
                    <div class="lead-name-cell">
                        <div class="lead-avatar" style="background:${color}">${initials(name)}</div>
                        <span>${escapeHtml(name)}</span>
                    </div>
                </td>
                <td>${escapeHtml(lead.phone_number || "—")}</td>
                <td>${budgetBadge}</td>
                <td>${timelineBadge}</td>
                <td>${calledSelect}</td>
                <td>${formatDuration(lead.duration)}</td>
                <td>${formatCredits(lead.credits_used)}</td>
                <td>${relativeTime(lead.updated_at)}</td>
                <td>
                    <button class="btn-detail" title="View details">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                    </button>
                </td>
            `;
            $tbody.appendChild(tr);
        });
    }

    function updateStats() {
        $statTotal.textContent = leads.length;
        const calledCount = leads.filter(l => l.called && l.called !== "").length;
        $statCalled.textContent = calledCount;

        const budgets = leads.filter(l => l.budget != null)
            .map(l => {
                const clean = String(l.budget).replace(/[^0-9.]/g, "");
                return parseFloat(clean);
            })
            .filter(b => !isNaN(b));
        $statBudget.textContent = budgets.length
            ? formatCurrency(budgets.reduce((a, b) => a + b, 0) / budgets.length)
            : "—";

        const totalCredits = leads.reduce((s, l) => s + (l.credits_used || 0), 0);
        $statCredits.textContent = totalCredits > 0 ? totalCredits.toLocaleString() : "—";
    }

    function showLoading(show) {
        $loadingState.style.display = show ? "flex" : "none";
        if (show) {
            $table.style.display = "none";
            $emptyState.style.display = "none";
        }
    }

    function setAPIStatus(online) {
        if (online) {
            $statusDot.style.background = "var(--green)";
            $statusDot.style.boxShadow = "0 0 6px rgba(22,163,74,.4)";
            $statusLabel.textContent = "API Connected";
        } else {
            $statusDot.style.background = "var(--rose)";
            $statusDot.style.boxShadow = "0 0 6px rgba(225,29,72,.4)";
            $statusLabel.textContent = "API Offline";
        }
    }

    function updateLastUpdated() {
        $lastUpdated.textContent = `Updated ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`;
    }

    // ── Search / Filter ─────────────────────────────────────────
    function filteredLeads() {
        const q = $searchInput.value.trim().toLowerCase();
        if (!q) return leads;
        return leads.filter(l =>
            (l.name && l.name.toLowerCase().includes(q)) ||
            (l.phone_number && l.phone_number.includes(q)) ||
            (l.timeline && l.timeline.toLowerCase().includes(q)) ||
            (l.call_summary && l.call_summary.toLowerCase().includes(q))
        );
    }

    // ── Modal ───────────────────────────────────────────────────
    function openModal(lead) {
        const name = lead.name || "Unknown";
        $modalTitle.textContent = `Lead Profile — ${name}`;

        const calledStatus = lead.called || "";
        const modalCalledSelect = `
            <select class="called-select modal-called-select" data-value="${escapeHtml(calledStatus)}" data-phone="${escapeHtml(lead.phone_number)}">
                <option value="" ${calledStatus === "" ? "selected" : ""}>Not Called</option>
                <option value="Called" ${calledStatus === "Called" ? "selected" : ""}>Called</option>
                <option value="No Answer" ${calledStatus === "No Answer" ? "selected" : ""}>No Answer</option>
                <option value="Follow Up" ${calledStatus === "Follow Up" ? "selected" : ""}>Follow Up</option>
                <option value="Busy" ${calledStatus === "Busy" ? "selected" : ""}>Busy</option>
            </select>
        `;

        const detailsHTML = `
            <div class="modal-grid">
                <div class="modal-info-panel">
                    <div class="info-row">
                        <span class="info-label">Phone Number</span>
                        <span class="info-val">${escapeHtml(lead.phone_number || "—")}</span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">Budget</span>
                        <span class="info-val">${lead.budget != null ? escapeHtml(formatBudgetDisplay(lead.budget)) : "—"}</span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">Timeline</span>
                        <span class="info-val">${escapeHtml(lead.timeline || "—")}</span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">Call Status</span>
                        <div class="info-val">${modalCalledSelect}</div>
                    </div>
                    <div class="info-row">
                        <span class="info-label">Duration</span>
                        <span class="info-val">${formatDuration(lead.duration)}</span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">Credits Used</span>
                        <span class="info-val">${formatCredits(lead.credits_used)}</span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">Updated At</span>
                        <span class="info-val" style="font-size:.78rem">${fullDateTime(lead.updated_at)}</span>
                    </div>
                </div>
                <div class="modal-summary-panel">
                    <span class="info-label" style="display:block;margin-bottom:8px">Agent Call Summary</span>
                    ${!lead.call_summary 
                        ? `
                            <div class="no-summary" style="padding: 20px 0">
                                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="opacity:.3">
                                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                                </svg>
                                <p style="font-size: .8rem">No summary available yet.</p>
                            </div>
                          `
                        : `<div class="modal-detail-value summary" style="max-height: 220px">${escapeHtml(lead.call_summary)}</div>`
                    }
                </div>
            </div>
        `;

        $modalBody.innerHTML = detailsHTML;
        $modalOverlay.classList.add("open");
    }

    function closeModal() {
        $modalOverlay.classList.remove("open");
    }

    // ── Utility ─────────────────────────────────────────────────
    function escapeHtml(str) {
        const el = document.createElement("span");
        el.textContent = str;
        return el.innerHTML;
    }

    // ── Event Listeners ─────────────────────────────────────────

    // Period filter buttons
    document.querySelectorAll(".filter-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            activePeriod = btn.dataset.period;

            $customRange.style.display = activePeriod === "custom" ? "flex" : "none";

            // Update subtitle
            const labels = { last_24h: "Last 24 hours", last_week: "Last 7 days", custom: "Custom date range" };
            $pageSubtitle.textContent = labels[activePeriod] || "Overview";

            if (activePeriod !== "custom") fetchLeads();
        });
    });

    // Custom date apply
    $btnApply.addEventListener("click", () => {
        if (!$fromDate.value) {
            $fromDate.focus();
            return;
        }
        fetchLeads();
    });

    // Search (debounced)
    let searchTimer;
    $searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => renderTable(filteredLeads()), 200);
    });

    // Refresh
    $btnRefresh.addEventListener("click", () => {
        $btnRefresh.classList.add("spin");
        fetchLeads().finally(() => {
            setTimeout(() => $btnRefresh.classList.remove("spin"), 800);
        });
    });

    // Modal close
    $modalClose.addEventListener("click", closeModal);
    $modalOverlay.addEventListener("click", (e) => {
        if (e.target === $modalOverlay) closeModal();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeModal();
    });

    // Handle Called status change & click events via delegation
    $tbody.addEventListener("change", (e) => {
        if (e.target.classList.contains("called-select")) {
            const select = e.target;
            const newStatus = select.value;
            const phoneNumber = select.dataset.phone;
            select.dataset.value = newStatus;
            updateCalledStatus(phoneNumber, newStatus);
        }
    });

    $tbody.addEventListener("click", (e) => {
        if (e.target.classList.contains("called-select")) {
            e.stopPropagation();
        }
    });

    $modalBody.addEventListener("change", (e) => {
        if (e.target.classList.contains("modal-called-select")) {
            const select = e.target;
            const newStatus = select.value;
            const phoneNumber = select.dataset.phone;
            select.dataset.value = newStatus;
            updateCalledStatus(phoneNumber, newStatus);
        }
    });

    // ── Init ────────────────────────────────────────────────────
    fetchLeads();
})();
