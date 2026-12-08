/* =====================================================
   MIS CITAS - ODONTÓLOGO
   Diseño y comportamiento de consulta alineados al módulo
   administrativo. Solo consulta las citas propias.
   Acciones disponibles: ver descripción e imprimir comprobante.
===================================================== */
(() => {
    "use strict";

    const $ = id => document.getElementById(id);
    const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
    const normalize = value => String(value ?? "").normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const pad = value => String(value).padStart(2, "0");
    const localISO = date => `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
    const dateOf = cita => String(cita.fecha_hora || "").slice(0, 10);
    const timeOf = value => {
        const match = String(value || "").match(/T(\d{2}):(\d{2})/);
        return match ? `${match[1]}:${match[2]}` : "--:--";
    };
    const dateFromISO = value => {
        const [year, month, day] = String(value).slice(0,10).split("-").map(Number);
        return new Date(year, month-1, day);
    };
    const displayDate = value => dateFromISO(value).toLocaleDateString("es-MX", {
        day:"2-digit", month:"short", year:"numeric"
    });
    const displayTime = value => {
        const [hour, minute] = timeOf(value).split(":").map(Number);
        if (!Number.isFinite(hour)) return "--:--";
        return new Date(2000,0,1,hour,minute).toLocaleTimeString("es-MX", {
            hour:"2-digit", minute:"2-digit", hour12:true
        });
    };
    const money = value => Number(value || 0).toLocaleString("es-MX", {
        style: "currency", currency: "MXN"
    });
    const statusOf = cita => String(cita.estado || "PENDIENTE").toUpperCase();
    const statusLabel = state => state.charAt(0) + state.slice(1).toLowerCase();

    let citas = [];
    let pacientes = [];
    let servicios = [];
    let odontologoId = null;
    let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    let selectedDate = localISO(new Date());
    let citaDescripcionActiva = null;

    function notice(message, isError = false) {
        const element = $("notice");
        if (!element) return;
        element.textContent = message;
        element.style.color = isError ? "#b91c1c" : "#166534";
        if (notice.timeout) window.clearTimeout(notice.timeout);
        notice.timeout = window.setTimeout(() => {
            if (element.textContent === message) element.textContent = "";
        }, 4500);
    }

    const patient = id => pacientes.find(item => String(item.id) === String(id));
    const service = id => servicios.find(item => String(item.id) === String(id));
    const patientName = id => {
        const item = patient(id);
        return item ? `${item.nombre || ""} ${item.apellido || ""}`.trim() : "Paciente no encontrado";
    };
    const serviceName = id => service(id)?.nombre || "Servicio no encontrado";

    function currentDentistName() {
        const user = window.odontologoActual?.usuario || {};
        return `${user.nombre || ""} ${user.apellido || ""}`.trim() || "Odontólogo";
    }

    async function loadData() {
        if (typeof client === "undefined" || !client?.from) {
            throw new Error("No se encontró el cliente de Supabase. Comprueba que app.js se cargue antes de odontologoCitas.js.");
        }
        const context = await window.odontologoAccessReady;
        if (!context?.odontologoId) throw new Error("No fue posible identificar al odontólogo autenticado.");
        odontologoId = context.odontologoId;

        const { data: appointments, error: appointmentsError } = await client
            .from("Citas")
            .select("id, fecha_hora, estado, paciente, servicio, odontologo, descripcion")
            .eq("odontologo", odontologoId)
            .order("fecha_hora", { ascending: true });
        if (appointmentsError) throw appointmentsError;
        citas = appointments || [];

        const patientIds = [...new Set(citas.map(item => item.paciente).filter(value => value != null))];
        const serviceIds = [...new Set(citas.map(item => item.servicio).filter(value => value != null))];
        const [patientsResult, servicesResult] = await Promise.all([
            patientIds.length
                ? client.from("Pacientes").select("id, nombre, apellido, avatar, cliente").in("id", patientIds)
                : Promise.resolve({ data: [], error: null }),
            serviceIds.length
                ? client.from("Servicios").select("id, nombre, costo").in("id", serviceIds)
                : Promise.resolve({ data: [], error: null })
        ]);
        if (patientsResult.error) throw patientsResult.error;
        if (servicesResult.error) throw servicesResult.error;
        pacientes = patientsResult.data || [];
        servicios = servicesResult.data || [];

        // Mantener disponibles las cachés usadas por comprobante.js y odontologo.js.
        window.pacientesOdontologoCache = pacientes;
        window.serviciosOdontologoCache = servicios;
        if (typeof pacientesOdontologoCache !== "undefined") pacientesOdontologoCache = pacientes;
        if (typeof serviciosOdontologoCache !== "undefined") serviciosOdontologoCache = servicios;

        fillServiceFilter();
        render();
        const visibles = citas.filter(item => statusOf(item) !== "CANCELADA").length;
        notice(`Se encontraron ${visibles} cita(s) no cancelada(s) asignada(s) a tu agenda.`);
    }

    function fillServiceFilter() {
        const select = $("filterService");
        if (!select) return;
        const previous = select.value;
        select.innerHTML = '<option value="">Todos los servicios</option>' + servicios
            .map(item => `<option value="${safe(item.id)}">${safe(item.nombre)}</option>`).join("");
        select.value = previous;
    }

    function searchQuery() { return normalize($("searchAppointment")?.value || ""); }

    function matchesSearch(cita, query) {
        if (!query) return true;
        return normalize([
            cita.id, `#${cita.id}`, patientName(cita.paciente), serviceName(cita.servicio)
        ].join(" ")).includes(query);
    }

    function filteredAppointments() {
        const query = searchQuery();
        const serviceId = $("filterService")?.value || "";
        const state = ($("filterStatus")?.value || "").toUpperCase();
        return citas.filter(cita => {
            if (dateOf(cita) !== selectedDate) return false;
            if (serviceId && String(cita.servicio) !== String(serviceId)) return false;
            if (state && statusOf(cita) !== state) return false;
            return matchesSearch(cita, query);
        }).sort((a,b) => String(a.fecha_hora).localeCompare(String(b.fecha_hora)));
    }

    function matchingAppointmentDates() {
        const query = searchQuery();
        const serviceId = $("filterService")?.value || "";
        const state = ($("filterStatus")?.value || "").toUpperCase();
        const matches = new Set();
        if (!query && !serviceId && !state) return matches;
        citas.forEach(cita => {
            if (!cita.fecha_hora || statusOf(cita) === "CANCELADA") return;
            if (serviceId && String(cita.servicio) !== String(serviceId)) return;
            if (state && statusOf(cita) !== state) return;
            if (matchesSearch(cita, query)) matches.add(dateOf(cita));
        });
        return matches;
    }

    function renderCalendar() {
        const calendar = $("calendar");
        if (!calendar) return;
        const first = new Date(month.getFullYear(), month.getMonth(), 1);
        const days = new Date(month.getFullYear(), month.getMonth()+1, 0).getDate();
        const offset = (first.getDay()+6)%7;
        $("calendarLabel").textContent = first.toLocaleDateString("es-MX", { month:"long", year:"numeric" });
        const matches = matchingAppointmentDates();
        let html = ["L","M","M","J","V","S","D"].map(day => `<div class="day-name">${day}</div>`).join("");
        for (let i=0; i<offset; i++) html += '<div class="day empty"></div>';
        for (let day=1; day<=days; day++) {
            const date = localISO(new Date(month.getFullYear(), month.getMonth(), day));
            const total = citas.filter(cita => dateOf(cita) === date && statusOf(cita) !== "CANCELADA").length;
            html += `<button type="button" class="day ${date===localISO(new Date())?"today":""} ${date===selectedDate?"selected":""} ${matches.has(date)?"coincide-busqueda":""}"
                data-date="${date}" aria-label="${day}, ${total} citas" title="${matches.has(date)?"Hay citas que coinciden con los filtros":""}">
                <b>${day}</b>${total ? `<small>${total} cita${total===1?"":"s"}</small>` : ""}</button>`;
        }
        calendar.innerHTML = html;
    }

    function renderTable() {
        const tbody = $("appointmentsBody");
        if (!tbody) return;
        const rows = filteredAppointments();
        const totalDay = citas.filter(cita => dateOf(cita) === selectedDate && statusOf(cita) !== "CANCELADA").length;
        const counter = $("contador-citas-dia");
        if (counter) counter.textContent = `Total del día: ${totalDay} ${totalDay===1?"cita":"citas"} (sin canceladas) · Mostrando: ${rows.length}`;

        tbody.innerHTML = rows.map(cita => {
            const state = statusOf(cita);
            const label = statusLabel(state);
            const serviceInfo = service(cita.servicio);
            const description = String(cita.descripcion || "").trim();
            const descriptionButton = `<button type="button" data-action="description" data-id="${safe(cita.id)}" title="${description ? "Ver o editar descripción de la cita" : "Agregar descripción a la cita"}"><i class="bi bi-journal-text"></i> ${description ? "Editar descripción" : "Agregar descripción"}</button>`;
            const receiptButton = `<button type="button" data-action="receipt" data-id="${safe(cita.id)}"><i class="bi bi-file-earmark-pdf"></i> Comprobante</button>`;
            return `<tr>
                <td><b>#${safe(cita.id)}</b><small>${safe(displayDate(dateOf(cita)))} · ${safe(displayTime(cita.fecha_hora))}</small></td>
                <td>${safe(patientName(cita.paciente))}</td>
                <td>${safe(serviceName(cita.servicio))}<small>${safe(money(serviceInfo?.costo))}</small></td>
                <td>${safe(currentDentistName())}</td>
                <td><span class="pill ${safe(label)}">${safe(label)}</span></td>
                <td><div class="actions">${descriptionButton}</div></td>
                <td><div class="actions">${receiptButton}</div></td>
            </tr>`;
        }).join("") || '<tr><td colspan="7" class="emptymsg">No hay citas que coincidan con los filtros seleccionados para este día.</td></tr>';
    }

    function render() { renderCalendar(); renderTable(); }

    function selectDate(date) {
        if (date !== selectedDate) {
            $("searchAppointment").value = "";
            $("filterService").value = "";
            $("filterStatus").value = "";
        }
        selectedDate = date;
        render();
    }

    function openDescription(cita) {
        citaDescripcionActiva = cita;
        const modal = $("modalVerDescripcionCita");
        const textarea = $("textoDescripcionCita");
        const saveButton = $("btnGuardarDescripcionCita");
        if (!modal || !textarea) return;
        textarea.value = String(cita.descripcion || "").trim();
        textarea.placeholder = "Agrega una descripción o nota para esta cita...";
        textarea.disabled = false;
        if (saveButton) { saveButton.disabled = false; saveButton.textContent = "Guardar cambios"; }
        modal.style.display = "flex";
        textarea.focus();
    }

    async function saveDescription() {
        if (!citaDescripcionActiva) return;
        const textarea = $("textoDescripcionCita");
        const saveButton = $("btnGuardarDescripcionCita");
        const description = String(textarea?.value || "").trim();
        if (description.length > 2000) {
            notice("La descripción no puede superar los 2000 caracteres.", true);
            return;
        }
        if (!client?.rpc) {
            notice("No se encontró la conexión RPC de Supabase.", true);
            return;
        }
        if (saveButton) { saveButton.disabled = true; saveButton.textContent = "Guardando..."; }
        if (textarea) textarea.disabled = true;
        try {
            // La función RPC valida en servidor que la cita pertenezca al odontólogo autenticado.
            const { data, error } = await client.rpc("actualizar_descripcion_cita", {
                p_cita_id: String(citaDescripcionActiva.id),
                p_descripcion: description
            });
            if (error) throw error;
            if (data === false) throw new Error("No se encontró la cita o no tienes permiso para modificarla.");

            citaDescripcionActiva.descripcion = description;
            const index = citas.findIndex(item => String(item.id) === String(citaDescripcionActiva.id));
            if (index !== -1) citas[index].descripcion = description;
            renderTable();
            notice("Descripción guardada correctamente.");
            closeDescription();
        } catch (error) {
            console.error("Error guardando la descripción de la cita:", error);
            notice(error.message || "No se pudo guardar la descripción.", true);
        } finally {
            if (saveButton) { saveButton.disabled = false; saveButton.textContent = "Guardar cambios"; }
            if (textarea) textarea.disabled = false;
        }
    }

    function closeDescription() {
        const modal = $("modalVerDescripcionCita");
        if (modal) modal.style.display = "none";
        citaDescripcionActiva = null;
    }

    function printReceipt(cita) {
        const serviceInfo = service(cita.servicio);
        const payload = {
            id: cita.id,
            paciente: patientName(cita.paciente),
            servicio: serviceInfo?.nombre || "Servicio no especificado",
            fecha: displayDate(dateOf(cita)),
            hora: displayTime(cita.fecha_hora),
            costo: Number(serviceInfo?.costo || 0),
            odontologo: currentDentistName()
        };
        if (typeof window.imprimirComprobanteOdontologo === "function") {
            window.imprimirComprobanteOdontologo(cita, payload);
        } else if (typeof window.generarComprobanteCita === "function") {
            window.generarComprobanteCita(payload);
        } else {
            notice("No se cargó comprobante.js. Comprueba que esté incluido antes de odontologoCitas.js.", true);
        }
    }

    function bindEvents() {
        $("calendar")?.addEventListener("click", event => {
            const button = event.target.closest("button[data-date]");
            if (button) selectDate(button.dataset.date);
        });
        $("prevMonth")?.addEventListener("click", () => { month = new Date(month.getFullYear(), month.getMonth()-1, 1); renderCalendar(); });
        $("nextMonth")?.addEventListener("click", () => { month = new Date(month.getFullYear(), month.getMonth()+1, 1); renderCalendar(); });
        $("todayMonth")?.addEventListener("click", () => { const today = new Date(); month = new Date(today.getFullYear(), today.getMonth(), 1); selectDate(localISO(today)); });
        $("searchAppointment")?.addEventListener("input", render);
        $("filterService")?.addEventListener("change", render);
        $("filterStatus")?.addEventListener("change", render);
        $("clearFilters")?.addEventListener("click", () => {
            $("searchAppointment").value = "";
            $("filterService").value = "";
            $("filterStatus").value = "";
            render();
        });
        $("appointmentsBody")?.addEventListener("click", event => {
            const button = event.target.closest("button[data-action]");
            if (!button || button.disabled) return;
            const cita = citas.find(item => String(item.id) === String(button.dataset.id));
            if (!cita) return;
            if (button.dataset.action === "description") openDescription(cita);
            if (button.dataset.action === "receipt") printReceipt(cita);
        });
        $("cerrarDescripcionCita")?.addEventListener("click", closeDescription);
        $("btnCerrarDescripcionCita")?.addEventListener("click", closeDescription);
        $("btnGuardarDescripcionCita")?.addEventListener("click", saveDescription);
        $("modalVerDescripcionCita")?.addEventListener("click", event => {
            if (event.target === $("modalVerDescripcionCita")) closeDescription();
        });
        document.addEventListener("keydown", event => {
            if (event.key === "Escape") closeDescription();
        });
    }

    document.addEventListener("DOMContentLoaded", async () => {
        bindEvents();
        try {
            await loadData();
        } catch (error) {
            console.error("Error cargando las citas del odontólogo:", error);
            notice(`No se pudieron cargar tus citas: ${error.message || "revisa la conexión y los permisos"}`, true);
            const tbody = $("appointmentsBody");
            if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="emptymsg">Ocurrió un error al consultar tus citas.</td></tr>';
        }
    });
})();
