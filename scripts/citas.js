/* ============================================================
   ADMINISTRACIÓN DE CITAS — CONEXIÓN REAL A SUPABASE
   Mantiene la estructura visual de citas.html y reutiliza
   los modales y reglas de estado de adminDashboard.
============================================================ */
(() => {
    "use strict";

    const $ = (id) => document.getElementById(id);
    const safe = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({
        "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    }[c]));
    const money = n => Number(n || 0).toLocaleString("es-MX", {
        style: "currency", currency: "MXN"
    });
    const pad = n => String(n).padStart(2, "0");
    const localISO = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
    const dateFromISO = s => {
        const [y,m,d] = String(s).split("-").map(Number);
        return new Date(y, m-1, d);
    };
    const timeOf = value => {
        const m = String(value || "").match(/T(\d{2}):(\d{2})/);
        return m ? `${m[1]}:${m[2]}` : "";
    };
    const normalize = s => String(s || "").normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

    let citas = [];
    let pacientes = [];
    let servicios = [];
    let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    let selectedDate = localISO(new Date());
    let idCancelar = null;
    let idConfirmar = null;
    let modifyingId = null;

    const ACTIVE_STATES = ["PENDIENTE", "CONFIRMADA"];
    const TIMES = ["16:30:00","17:00:00","17:30:00","18:00:00","18:30:00","19:00:00","19:30:00"];
    let newDoctorSchedules = [];
    let modifyDoctorSchedules = [];
    let modifySlotRequest = 0;

    function notice(message, error = false) {
        const el = $("notice");
        if (!el) return;
        el.textContent = message;
        el.style.color = error ? "#b91c1c" : "#166534";
        window.setTimeout(() => { if (el.textContent === message) el.textContent = ""; }, 4500);
    }

    function patient(id) {
        return pacientes.find(p => String(p.id) === String(id));
    }
    function service(id) {
        return servicios.find(s => String(s.id) === String(id));
    }
    function patientName(id) {
        const p = patient(id);
        return p ? `${p.nombre || ""} ${p.apellido || ""}`.trim() : "Paciente no encontrado";
    }
    function serviceName(id) {
        return service(id)?.nombre || "Servicio no encontrado";
    }
    function formatDate(value) {
        if (!value) return "";
        const d = dateFromISO(String(value).slice(0,10));
        return d.toLocaleDateString("es-MX", {day:"2-digit", month:"short", year:"numeric"});
    }
    function dateTimeForDay(cita) {
        return String(cita.fecha_hora || "").slice(0,10);
    }
    function status(cita) {
        return String(cita.estado || "PENDIENTE").toUpperCase();
    }

    async function loadData() {
        if (typeof client === "undefined") {
            throw new Error("No se encontró el cliente de Supabase. Verifica que app.js se cargue antes de citas.js.");
        }
        const [c, p, s] = await Promise.all([
            client.from("Citas")
                .select("id, fecha_hora, estado, paciente, servicio, odontologo")
                .order("fecha_hora", {ascending:false}),
            client.from("Pacientes")
                .select("id, nombre, apellido, avatar")
                .order("nombre", {ascending:true}),
            client.from("Servicios")
                .select("id, nombre, costo")
                .order("nombre", {ascending:true})
        ]);
        if (c.error) throw c.error;
        if (p.error) throw p.error;
        if (s.error) throw s.error;
        citas = c.data || [];
        pacientes = p.data || [];
        servicios = s.data || [];
        fillServiceFilters();
        render();
    }

    function fillServiceFilters() {
        const select = $("filterService");
        if (!select) return;
        const current = select.value;
        select.innerHTML = '<option value="">Todos los servicios</option>' +
            servicios.map(s => `<option value="${safe(s.id)}">${safe(s.nombre)}</option>`).join("");
        select.value = current;
    }

    function filteredAppointments() {
        const q = normalize($("searchAppointment")?.value || "");
        const serviceId = $("filterService")?.value || "";
        const state = ($("filterStatus")?.value || "").toUpperCase();

        return citas.filter(c => {
            if (dateTimeForDay(c) !== selectedDate) return false;
            if (serviceId && String(c.servicio) !== String(serviceId)) return false;
            if (state && status(c) !== state) return false;
            const searchable = normalize([
                c.id, `#${c.id}`, patientName(c.paciente),
                serviceName(c.servicio), "Virginia Hernández Sánchez",
                c.odontologo
            ].join(" "));
            return !q || searchable.includes(q);
        }).sort((a,b) => String(a.fecha_hora).localeCompare(String(b.fecha_hora)));
    }

    function renderTable() {
        const tbody = $("appointmentsBody");
        if (!tbody) return;
        const rows = filteredAppointments();
        const totalDia = citas.filter(c =>
            dateTimeForDay(c) === selectedDate && status(c) !== "CANCELADA"
        ).length;
        const contador = $("contador-citas-dia");
        if (contador) {
            contador.textContent = `Total del día: ${totalDia} ${totalDia === 1 ? "cita" : "citas"} (sin canceladas) · Mostrando: ${rows.length}`;
        }
        tbody.innerHTML = rows.map(c => {
            const st = status(c);
            const date = dateTimeForDay(c);
            const time = timeOf(c.fecha_hora);
            const s = service(c.servicio);
            let actions = `<button type="button" data-action="descargarComprobante" data-id="${safe(c.id)}">Comprobante</button>`;
            if (st === "PENDIENTE") {
                actions = `
                    <button type="button" data-action="confirm" data-id="${safe(c.id)}">Confirmar</button>
                    <button type="button" data-action="edit" data-id="${safe(c.id)}">Editar</button>
                    <button type="button" class="danger" data-action="cancel" data-id="${safe(c.id)}">Cancelar</button>
                    <button type="button" data-action="descargarComprobante" data-id="${safe(c.id)}">Comprobante</button>`;
            } else if (st === "CONFIRMADA") {
                actions = `
                    <button type="button" data-action="edit" data-id="${safe(c.id)}">Editar</button>
                    <button type="button" class="danger" data-action="cancel" data-id="${safe(c.id)}">Cancelar</button>
                    <button type="button" data-action="descargarComprobante" data-id="${safe(c.id)}">Comprobante</button>`;
            }
            return `<tr>
                <td><b>#${safe(c.id)}</b><small>${formatDate(date)} · ${safe(time)}</small></td>
                <td>${safe(patientName(c.paciente))}</td>
                <td>${safe(serviceName(c.servicio))}<small>${money(s?.costo)}</small></td>
                <td>Dra. Virginia Hernández Sánchez</td>
                <td><span class="pill ${safe(st.charAt(0)+st.slice(1).toLowerCase())}">${safe(st.charAt(0)+st.slice(1).toLowerCase())}</span></td>
                <td><div class="actions">${actions}</div></td>
            </tr>`;
        }).join("") || `<tr><td colspan="6" class="emptymsg">No hay citas que coincidan con los filtros seleccionados para este día.</td></tr>`;
    }

    function allSlotsFull(date) {
        const d = dateFromISO(date);
        // La agenda del administrador trabaja de lunes a viernes.
        if ([0,6].includes(d.getDay())) return false;
        const occupied = new Set(citas
            .filter(c => dateTimeForDay(c) === date && ACTIVE_STATES.includes(status(c)))
            .map(c => `${String(c.odontologo || 1)}|${timeOf(c.fecha_hora)}:00`));
        // Para la vista mensual se marca lleno si los siete horarios de la Dra. están ocupados.
        return TIMES.every(t => occupied.has(`1|${t}`));
    }

    function matchingAppointmentDates() {
        const q = normalize($("searchAppointment")?.value || "");
        const serviceId = $("filterService")?.value || "";
        const state = ($("filterStatus")?.value || "").toUpperCase();
        const matches = new Set();

        if (!q && !serviceId) return matches;

        citas.forEach(c => {
            if (!c.fecha_hora || status(c) === "CANCELADA") return;
            if (serviceId && String(c.servicio) !== String(serviceId)) return;
            if (state && status(c) !== state) return;

            const searchable = normalize([
                patientName(c.paciente),
                serviceName(c.servicio)
            ].join(" "));

            if (!q || searchable.includes(q)) {
                matches.add(dateTimeForDay(c));
            }
        });
        return matches;
    }

    function renderCalendar() {
        const calendar = $("calendar");
        if (!calendar) return;
        const first = new Date(month.getFullYear(), month.getMonth(), 1);
        const count = new Date(month.getFullYear(), month.getMonth()+1, 0).getDate();
        const offset = (first.getDay()+6)%7;
        $("calendarLabel").textContent = first.toLocaleDateString("es-MX", {month:"long",year:"numeric"});
        const fechasCoincidentes = matchingAppointmentDates();
        let html = ["L","M","M","J","V","S","D"].map(x => `<div class="day-name">${x}</div>`).join("");
        for (let i=0; i<offset; i++) html += '<div class="day empty"></div>';
        for (let n=1; n<=count; n++) {
            const d = localISO(new Date(month.getFullYear(),month.getMonth(),n));
            // El calendario muestra todas las citas excepto las canceladas,
            // igual que la consulta general del calendario del odontólogo.
            const total = citas.filter(c =>
                dateTimeForDay(c) === d && status(c) !== "CANCELADA"
            ).length;
            html += `<button type="button" class="day ${d===localISO(new Date())?"today":""} ${d===selectedDate?"selected":""} ${fechasCoincidentes.has(d)?"coincide-busqueda":""}"
                data-date="${d}" aria-label="${n}, ${total} citas" title="${fechasCoincidentes.has(d)?"Hay citas que coinciden con la búsqueda":""}">
                <b>${n}</b>
                ${allSlotsFull(d) ? '<span class="day-full-dot" title="Sin horarios disponibles"></span>' : ''}
                ${total ? `<small>${total} cita${total===1?"":"s"}</small>` : ""}
            </button>`;
        }
        calendar.innerHTML = html;
    }

    function render() {
        renderCalendar();
        renderTable();
    }

    function selectDate(date) {
        if (date !== selectedDate) {
            if ($("searchAppointment")) $("searchAppointment").value = "";
            if ($("filterService")) $("filterService").value = "";
            if ($("filterStatus")) $("filterStatus").value = "";
        }
        selectedDate = date;
        render();
    }

    async function populateDentistSelects(){
        const selects=[$("cita-odontologo"),$("mod-cita-odontologo-admin")].filter(Boolean);
        if(!selects.length)return;
        const previous=selects.map(s=>s.value);
        selects.forEach(s=>{s.disabled=true;s.innerHTML='<option value="">Cargando odontólogos...</option>';});
        try{
            const {data,error}=await client.from("Odontologos")
                .select("id, Usuarios!Odontologos_Usuario_fkey(nombre, apellido)")
                .order("id");
            if(error)throw error;
            const rows=(data||[]).filter(o=>o.Usuarios);
            const draVirginia=rows.find(o =>
                normalize(`${o.Usuarios.nombre} ${o.Usuarios.apellido}`) ===
                normalize("Virginia Hernandez Sanchez")
            );
            selects.forEach((s,i)=>{
                s.innerHTML='<option value="" disabled>Selecciona odontólogo</option>';
                rows.forEach(o=>{const op=document.createElement("option");op.value=o.id;op.textContent=`${o.Usuarios.nombre} ${o.Usuarios.apellido}`;s.appendChild(op);});
                const previousExists=previous[i]&&rows.some(o=>String(o.id)===String(previous[i]));
                if(previousExists) s.value=previous[i];
                else if(i===0 && draVirginia) s.value=String(draVirginia.id);
                else if(i===1 && draVirginia && !previous[i]) s.value=String(draVirginia.id);
                s.disabled=false;
            });
        }catch(err){console.error("No se pudieron cargar los odontólogos:",err);selects.forEach(s=>{s.innerHTML='<option value="">Error al cargar odontólogos</option>';s.disabled=false;});}
    }

    async function openNewAppointment() {
        $("modalNuevaCita").style.display = "flex";
        $("formNuevaCita")?.reset();
        const patientSearch = $("cita-paciente")?.closest(".paciente-autocomplete")?.querySelector(".busqueda-paciente-cita");
        if (patientSearch) {
            patientSearch.value = "";
            patientSearch.setCustomValidity("");
            const clearButton = patientSearch.parentElement?.querySelector(".limpiar-paciente-cita");
            if (clearButton) clearButton.style.display = "none";
        }
        $("cita-fecha").value = selectedDate;
        $("cita-hora").value = "";
        $("texto-fecha-seleccionada").textContent = formatDate(selectedDate);
        $("calendario-flotante").style.display = "none";
        $("feedback-cita").textContent = "";
        slotCheckRequest++;
        const fechaElegida = dateFromISO(selectedDate);
        newCalMonth = new Date(fechaElegida.getFullYear(), fechaElegida.getMonth(), 1);
        populateAppointmentSelects();
        setupPatientSearch();
        await populateDentistSelects();
        await loadDoctorSchedules("cita-odontologo", "new");
        renderNewDateCalendar();
        renderNewHours();
        await checkNewSlots();
    }

    function closeNewAppointment() {
        $("modalNuevaCita").style.display = "none";
        $("formNuevaCita")?.reset();
        $("feedback-cita").textContent = "";
        $("texto-fecha-seleccionada").textContent = "Selecciona una fecha";
        $("calendario-flotante").style.display = "none";
    }

    function setupPatientSearch() {
        const select = $("cita-paciente");
        if (!select || select.dataset.autocompleteReady === "true") return;

        const wrapper = document.createElement("div");
        wrapper.className = "paciente-autocomplete";
        select.parentElement.insertBefore(wrapper, select);
        wrapper.appendChild(select);

        const search = document.createElement("input");
        search.type = "text";
        search.className = "busqueda-paciente-cita";
        search.placeholder = "Buscar paciente por nombre o apellido...";
        search.setAttribute("aria-label", "Buscar paciente");
        search.setAttribute("autocomplete", "off");
        search.setAttribute("role", "combobox");
        search.setAttribute("aria-autocomplete", "list");
        search.setAttribute("aria-expanded", "false");
        search.required = true;
        // Espacio para el botón de limpiar, sin cambiar el aspecto general del campo.
        search.style.paddingRight = "48px";
        wrapper.insertBefore(search, select);

        const clearButton = document.createElement("button");
        clearButton.type = "button";
        clearButton.className = "limpiar-paciente-cita";
        clearButton.textContent = "×";
        clearButton.setAttribute("aria-label", "Limpiar paciente");
        Object.assign(clearButton.style, {
            position: "absolute",
            top: "50%",
            right: "14px",
            transform: "translateY(-50%)",
            width: "28px",
            height: "28px",
            padding: "0",
            border: "0",
            borderRadius: "50%",
            background: "#eef2f7",
            color: "#64748b",
            fontFamily: "Arial, sans-serif",
            fontSize: "24px",
            fontWeight: "400",
            lineHeight: "24px",
            display: "none",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            zIndex: "2"
        });
        clearButton.addEventListener("mouseenter", () => {
            clearButton.style.background = "#e2e8f0";
            clearButton.style.color = "#1e293b";
        });
        clearButton.addEventListener("mouseleave", () => {
            clearButton.style.background = "#eef2f7";
            clearButton.style.color = "#64748b";
        });
        wrapper.appendChild(clearButton);

        const list = document.createElement("div");
        list.className = "sugerencias-paciente-cita";
        list.setAttribute("role", "listbox");
        list.hidden = true;
        wrapper.appendChild(list);

        const getOptions = () => Array.from(select.options)
            .filter(option => option.value)
            .map(option => ({ value: option.value, text: option.textContent.trim() }));

        let visibleOptions = [];
        let activeIndex = -1;

        // El select original se conserva para enviar el ID real del paciente.
        select.required = false;
        select.tabIndex = -1;
        select.setAttribute("aria-hidden", "true");
        select.classList.add("select-paciente-oculto");

        const updateClearButton = () => {
            clearButton.style.display = search.value ? "flex" : "none";
        };

        const closeList = () => {
            list.hidden = true;
            search.setAttribute("aria-expanded", "false");
            activeIndex = -1;
        };

        const choose = option => {
            if (!option) return;
            select.value = option.value;
            search.value = option.text;
            search.setCustomValidity("");
            updateClearButton();
            closeList();
            select.dispatchEvent(new Event("change", { bubbles: true }));
        };

        clearButton.addEventListener("mousedown", event => event.preventDefault());
        clearButton.addEventListener("click", () => {
            search.value = "";
            select.value = "";
            search.setCustomValidity("Selecciona un paciente de la lista.");
            updateClearButton();
            renderSuggestions();
            search.focus();
        });

        const renderSuggestions = () => {
            const query = normalize(search.value.trim());
            const allOptions = getOptions();
            visibleOptions = query
                ? allOptions.filter(option => normalize(option.text).includes(query))
                : allOptions;

            list.innerHTML = "";
            activeIndex = -1;

            if (!visibleOptions.length) {
                const empty = document.createElement("div");
                empty.className = "sin-resultados-paciente-cita";
                empty.textContent = "No se encontraron pacientes";
                list.appendChild(empty);
            } else {
                visibleOptions.forEach((option, index) => {
                    const item = document.createElement("button");
                    item.type = "button";
                    item.className = "sugerencia-paciente-cita";
                    item.setAttribute("role", "option");
                    item.setAttribute("aria-selected", "false");
                    item.textContent = option.text;
                    item.addEventListener("mousedown", event => event.preventDefault());
                    item.addEventListener("click", () => choose(option));
                    list.appendChild(item);
                });
            }

            list.hidden = false;
            search.setAttribute("aria-expanded", "true");
        };

        // Al enfocar/clicar se muestra la lista completa aunque el campo esté vacío.
        search.addEventListener("focus", renderSuggestions);
        search.addEventListener("click", renderSuggestions);

        search.addEventListener("input", () => {
            select.value = "";
            search.setCustomValidity("Selecciona un paciente de la lista.");
            updateClearButton();
            renderSuggestions();
        });

        search.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                closeList();
                return;
            }

            if (list.hidden && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                renderSuggestions();
            }

            const items = Array.from(list.querySelectorAll(".sugerencia-paciente-cita"));
            if (!items.length) return;

            if (event.key === "ArrowDown") {
                event.preventDefault();
                activeIndex = Math.min(activeIndex + 1, items.length - 1);
            } else if (event.key === "ArrowUp") {
                event.preventDefault();
                activeIndex = Math.max(activeIndex - 1, 0);
            } else if (event.key === "Enter" && activeIndex >= 0) {
                event.preventDefault();
                choose(visibleOptions[activeIndex]);
                return;
            } else {
                return;
            }

            items.forEach((item, index) => {
                const active = index === activeIndex;
                item.classList.toggle("activo", active);
                item.setAttribute("aria-selected", String(active));
            });
            items[activeIndex]?.scrollIntoView({ block: "nearest" });
        });

        // Cierra las sugerencias al pulsar o enfocar cualquier otro control.
        document.addEventListener("pointerdown", event => {
            if (!wrapper.contains(event.target)) closeList();
        }, true);
        document.addEventListener("focusin", event => {
            if (!wrapper.contains(event.target)) closeList();
        }, true);

        updateClearButton();
        select.dataset.autocompleteReady = "true";
    }

    function populateAppointmentSelects() {
        const ps = $("cita-paciente"), ss = $("cita-servicio");
        if (ps) ps.innerHTML = '<option value="" disabled selected>Selecciona paciente</option>' +
            pacientes.map(p => `<option value="${safe(p.id)}">${safe(p.nombre)} ${safe(p.apellido)}</option>`).join("");
        if (ss) ss.innerHTML = '<option value="" disabled selected>Selecciona servicio</option>' +
            servicios.map(s => `<option value="${safe(s.id)}">${safe(s.nombre)}</option>`).join("");
    }

    let newCalMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    let slotCheckRequest = 0;

    // Estas tres funciones reproducen las reglas del modal de adminDashboard.
    function todayLocal() {
        return localISO(new Date());
    }

    function hourAlreadyPassed(date, time) {
        if (date !== todayLocal()) return false;

        const now = new Date();
        const [hours, minutes] = String(time).split(":").map(Number);

        return now.getHours() * 60 + now.getMinutes() >=
            hours * 60 + minutes;
    }

    function dayHasNoMoreHours(date, lastHour = "19:30:00") {
        if (date !== todayLocal()) return false;

        const now = new Date();
        const [hours, minutes] = lastHour.split(":").map(Number);

        return now.getHours() * 60 + now.getMinutes() >=
            hours * 60 + minutes;
    }

    function renderNewDateCalendar() {
        const grid=$("dias-calendario"); if(!grid)return;
        const y=newCalMonth.getFullYear(),m=newCalMonth.getMonth(),today=dateFromISO(todayLocal());
        $("mes-año-display").textContent=newCalMonth.toLocaleDateString("es-MX",{month:"long",year:"numeric"});
        const first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate();
        const names=["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
        grid.innerHTML="";
        for(let n=1;n<=days;n++){
            const d=new Date(y,m,n),date=localISO(d),btn=document.createElement("button");
            btn.type="button";btn.className="cal-day";btn.textContent=n;btn.style.gridColumnStart=d.getDay()+1;
            const configured=newDoctorSchedules.some(h=>normalize(h.dia_semana)===normalize(names[d.getDay()]));
            if(date===$("cita-fecha")?.value)btn.classList.add("seleccionado");
            if(d<today||!configured||!$("cita-odontologo")?.value){btn.classList.add("disabled");btn.disabled=true;}
            else btn.addEventListener("click",async()=>{
                $("cita-fecha").value=date;$("cita-hora").value="";
                $("texto-fecha-seleccionada").textContent=`${pad(n)}/${pad(m+1)}/${y}`;
                $("calendario-flotante").style.display="none";
                renderNewHours();await checkNewSlots();
            });
            grid.appendChild(btn);
        }
        const prev=$("prev-month");if(prev)prev.disabled=y===today.getFullYear()&&m===today.getMonth();
    }

    function renderNewHours() {
        const box=$("horarios-contenedor");if(!box)return;
        const date=$("cita-fecha")?.value;box.innerHTML="";
        if(!date){box.innerHTML="<p>Selecciona una fecha para consultar horarios.</p>";return;}
        const dayNames=["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
        const dateObj=dateFromISO(date);
        const cfg=newDoctorSchedules.find(h=>normalize(h.dia_semana)===normalize(dayNames[dateObj.getDay()]));
        if(!cfg){box.innerHTML="<p>El odontólogo no tiene horarios configurados este día.</p>";return;}
        for(let m=minutesOf(cfg.hora_inicio);m+30<=minutesOf(cfg.hora_fin);m+=30){
            const t=`${pad(Math.floor(m/60))}:${pad(m%60)}:00`,btn=document.createElement("button");
            btn.type="button";btn.className="btn-hora";btn.dataset.valor=t;btn.textContent=t.slice(0,5);
            btn.addEventListener("click",()=>{
                if(btn.disabled)return;
                box.querySelectorAll(".btn-hora").forEach(x=>x.classList.remove("seleccionada"));
                btn.classList.add("seleccionada");
                $("cita-hora").value=t;
                showExistingAppointmentsNotice(Number(btn.dataset.citasExistentes||0));
            });
            box.appendChild(btn);
        }
        if(!box.children.length)box.innerHTML="<p>No hay horarios configurados para este día.</p>";
    }
    function minutesOf(value){const p=String(value||"").slice(0,8).split(":").map(Number);return (p[0]||0)*60+(p[1]||0);}
    async function loadDoctorSchedules(selectId,mode){
        const doctor=$(selectId)?.value;
        if(mode==="new")newDoctorSchedules=[];else modifyDoctorSchedules=[];
        if(!doctor)return;
        try{
            const {data,error}=await client.from("Horarios").select("dia_semana,hora_inicio,hora_fin").eq("odontologo",Number(doctor));
            if(error)throw error;
            if(mode==="new")newDoctorSchedules=data||[];else modifyDoctorSchedules=data||[];
        }catch(err){
            console.error("Error al cargar horarios del odontólogo:",err);
            const box=$(mode==="new"?"horarios-contenedor":"horarios-contenedor-mod-admin");
            if(box)box.innerHTML="<p>No se pudieron cargar los horarios del odontólogo.</p>";
        }
    }

    // Igual que adminDashboard: consulta la función RPC de Supabase,
    // no depende de la caché local de citas que puede estar desactualizada.
    async function fetchAppointmentsForDoctor(date, doctorId, excludeId=null) {
        const {data,error}=await client.rpc("obtener_horarios_ocupados",{p_fecha:date});
        if(error)throw error;
        return (data||[]).filter(c=>
            String(c.odontologo)===String(doctorId) &&
            String(c.id)!==String(excludeId) &&
            String(c.fecha_hora||"").startsWith(String(date))
        );
    }

    async function fetchOccupiedHours(date, doctorId, excludeId=null) {
        const appointments = await fetchAppointmentsForDoctor(date, doctorId, excludeId);
        return appointments.map(c=>{
            const value=String(c.fecha_hora||"");
            return value.includes("T") ? value.split("T")[1].slice(0,8) : "";
        });
    }

    function appointmentCountAtTime(appointments, time) {
        return appointments.filter(c=>{
            const value=String(c.fecha_hora||"");
            const hour=value.includes("T") ? value.split("T")[1].slice(0,8) : "";
            return hour===time;
        }).length;
    }

    function showExistingAppointmentsNotice(count, feedback=$("feedback-cita")) {
        if(!feedback)return;
        if(count>0){
            feedback.textContent=`Ya existe ${count} ${count===1?"cita":"citas"} a esta hora. Puedes agendar otra si es necesario.`;
            feedback.style.color="#9a6700";
        }else{
            feedback.textContent="";
        }
    }

    async function checkNewSlots() {
        const date = $("cita-fecha")?.value;
        const doctor = $("cita-odontologo")?.value;
        const box = $("horarios-contenedor");
        if (!box || !date || !doctor) return;

        const requestId = ++slotCheckRequest;
        const buttons = [...box.querySelectorAll(".btn-hora")];

        // Las citas existentes solo generan un aviso visual; no bloquean la hora.
        try {
            const appointments = await fetchAppointmentsForDoctor(date, doctor);
            if (requestId !== slotCheckRequest) return;

            buttons.forEach(btn => {
                const value = btn.dataset.valor;
                const count = appointmentCountAtTime(appointments, value);
                const passed = hourAlreadyPassed(date, value);

                btn.disabled = passed;
                btn.classList.remove("ocupada");
                btn.classList.toggle("con-citas", count > 0);
                btn.classList.remove("seleccionada");
                btn.dataset.citasExistentes = String(count);
                btn.title = passed
                    ? "Este horario ya pasó"
                    : count > 0
                        ? `Ya existe ${count} ${count === 1 ? "cita" : "citas"} a esta hora. Puedes seleccionar este horario.`
                        : "Horario disponible";
                btn.style.cursor = passed ? "not-allowed" : "pointer";
                btn.style.backgroundColor = passed ? "#e2e8f0" : "";
                btn.style.color = passed ? "#94a3b8" : "";
            });
        } catch (err) {
            console.error("Error al consultar citas existentes:", err);
            if (requestId !== slotCheckRequest) return;
            // Si falla la consulta del aviso, las horas futuras siguen seleccionables.
            buttons.forEach(btn => {
                const passed = hourAlreadyPassed(date, btn.dataset.valor);
                btn.disabled = passed;
                btn.classList.remove("ocupada", "con-citas");
                btn.title = passed ? "Este horario ya pasó" : "No se pudo consultar cuántas citas existen";
                btn.style.cursor = passed ? "not-allowed" : "pointer";
                btn.style.backgroundColor = passed ? "#e2e8f0" : "";
                btn.style.color = passed ? "#94a3b8" : "";
            });
        }
    }

    async function saveNewAppointment(e) {
        e.preventDefault();
        const btn = $("btnConfirmarCita"), feedback = $("feedback-cita");
        const paciente = $("cita-paciente").value, servicio = $("cita-servicio").value;
        const odontologo = $("cita-odontologo").value || "1";
        const fecha = $("cita-fecha").value, hora = $("cita-hora").value;
        if (!paciente || !servicio || !fecha || !hora) {
            feedback.textContent = "Completa los campos y selecciona un horario disponible.";
            feedback.style.color = "#dc2626"; return;
        }
        if (fecha < todayLocal() || [0, 6].includes(dateFromISO(fecha).getDay()) ||
            dayHasNoMoreHours(fecha, "19:30:00") || hourAlreadyPassed(fecha, hora)) {
            feedback.textContent = "La fecha u horario seleccionado ya no está disponible.";
            feedback.style.color = "#dc2626";
            await checkNewSlots();
            return;
        }

        try {
            btn.disabled = true;
            feedback.textContent = "Verificando disponibilidad...";
            feedback.style.color = "#2563eb";

            // La coincidencia de horario informa cuántas citas hay, pero permite agendar.
            let existingCount = 0;
            try {
                const appointmentsAtDate = await fetchAppointmentsForDoctor(fecha, odontologo);
                existingCount = appointmentCountAtTime(appointmentsAtDate, hora);
            } catch (lookupError) {
                console.warn("No se pudo consultar el número de citas en este horario:", lookupError);
            }
            if (existingCount > 0) {
                feedback.textContent = `Aviso: ya existe ${existingCount} ${existingCount === 1 ? "cita" : "citas"} a esta hora. Se permitirá agendar otra.`;
                feedback.style.color = "#9a6700";
            } else {
                feedback.textContent = "Agendando cita...";
            }

            if (hourAlreadyPassed(fecha, hora)) {
                feedback.textContent = "Ese horario ya pasó. Selecciona otro.";
                feedback.style.color = "#dc2626";
                await checkNewSlots();
                return;
            }

            const {error} = await client.from("Citas").insert({
                fecha_hora: `${fecha}T${hora}`,
                estado: "PENDIENTE",
                paciente: Number(paciente),
                odontologo: Number(odontologo),
                servicio: Number(servicio)
            });
            if (error) throw error;
            await loadData();
            closeNewAppointment();
            notice("Cita agendada correctamente.");
        } catch(err) {
            console.error(err);

    if (
        err.code === "23505" &&
        err.message.includes("idx_cita_unica_1_dia")
    ) {
        feedback.textContent = "No se pudo agendar: un paciente no puede tener dos citas en un día.";
    } else {
        feedback.textContent = "No se pudo agendar: " + err.message;
    }

    feedback.style.color = "#dc2626";
        } finally { btn.disabled = false; }
    }

    async function openModify(id) {
        const c=citas.find(x=>String(x.id)===String(id));if(!c)return;
        modifyingId=id;$("modalModificarCitaAdmin").style.display="flex";
        await populateDentistSelects();
        $("mod-cita-id-admin").value=id;$("mod-cita-paciente-admin").value=patientName(c.paciente);
        $("mod-cita-servicio-admin").innerHTML=servicios.map(s=>`<option value="${safe(s.id)}" ${String(s.id)===String(c.servicio)?"selected":""}>${safe(s.nombre)}</option>`).join("");
        $("mod-cita-odontologo-admin").value=c.odontologo||"";
        const date=dateTimeForDay(c),oldTime=timeOf(c.fecha_hora)+":00";
        $("mod-cita-fecha-admin").value=date;$("texto-fecha-seleccionada-mod-admin").textContent=formatDate(date);
        $("mod-cita-hora-admin").value=oldTime;$("costo-mod-cita-admin").textContent=money(service(c.servicio)?.costo);
        modifyMonth=dateFromISO(date);modifyMonth.setDate(1);
        await loadDoctorSchedules("mod-cita-odontologo-admin","modify");
        renderModifyCalendar(date);
        await renderModifyHours(date,id,oldTime);
    }

    let modifyMonth = new Date();
    function renderModifyCalendar(selected) {
        const grid=$("dias-calendario-mod-admin");if(!grid)return;
        const y=modifyMonth.getFullYear(),m=modifyMonth.getMonth(),today=dateFromISO(todayLocal());
        $("mes-año-display-mod-admin").textContent=modifyMonth.toLocaleDateString("es-MX",{month:"long",year:"numeric"});
        const first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate();
        const names=["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];grid.innerHTML="";
        for(let n=1;n<=days;n++){
            const d=new Date(y,m,n),date=localISO(d),btn=document.createElement("button");
            btn.type="button";btn.className="cal-day"+(date===selected?" seleccionado":"");btn.textContent=n;btn.style.gridColumnStart=d.getDay()+1;
            const configured=modifyDoctorSchedules.some(h=>normalize(h.dia_semana)===normalize(names[d.getDay()]));
            if(d<today||!configured) {btn.classList.add("disabled");btn.disabled=true;}
            else btn.addEventListener("click",async()=>{
                $("mod-cita-fecha-admin").value=date;$("mod-cita-hora-admin").value="";
                $("texto-fecha-seleccionada-mod-admin").textContent=formatDate(date);
                renderModifyCalendar(date);await renderModifyHours(date,modifyingId,null);
            });
            grid.appendChild(btn);
        }
        const prev=$("prev-month-mod-admin");if(prev)prev.disabled=y===today.getFullYear()&&m===today.getMonth();
    }
    async function renderModifyHours(date,id,oldTime) {
        const box=$("horarios-contenedor-mod-admin");if(!box)return;
        box.innerHTML="";
        const dayNames=["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
        const cfg=modifyDoctorSchedules.find(h=>normalize(h.dia_semana)===normalize(dayNames[dateFromISO(date).getDay()]));
        if(!cfg){box.innerHTML="<p>El odontólogo no tiene horarios configurados este día.</p>";$("mod-cita-hora-admin").value="";return;}
        for(let m=minutesOf(cfg.hora_inicio);m+30<=minutesOf(cfg.hora_fin);m+=30){
            const t=`${pad(Math.floor(m/60))}:${pad(m%60)}:00`,btn=document.createElement("button");
            btn.type="button";btn.className="btn-hora";btn.dataset.valor=t;btn.textContent=t.slice(0,5);
            btn.addEventListener("click",()=>{
                if(btn.disabled)return;
                box.querySelectorAll(".btn-hora").forEach(x=>x.classList.remove("seleccionada"));
                btn.classList.add("seleccionada");
                $("mod-cita-hora-admin").value=t;
                const count=Number(btn.dataset.citasExistentes||0);
                const feedback=$("feedback-modificar-admin");
                if(count>0&&feedback){
                    feedback.textContent=`Ya existe ${count} ${count===1?"cita":"citas"} a esta hora. Puedes guardar el cambio.`;
                    feedback.style.color="#9a6700";
                }else if(feedback){feedback.textContent="";}
            });
            box.appendChild(btn);
        }
        const request=++modifySlotRequest,buttons=[...box.querySelectorAll(".btn-hora")];
        const originalAppointment=citas.find(c=>String(c.id)===String(id));
        const originalSlot=dateTimeForDay(originalAppointment||{})===date
            ? timeOf(originalAppointment?.fecha_hora)+":00" : null;
        const slotToKeep=oldTime||originalSlot;
        buttons.forEach(b=>b.disabled=true);
        try{
            const occupied=await fetchOccupiedHours(date,$("mod-cita-odontologo-admin").value,id);
            if(request!==modifySlotRequest)return;
            buttons.forEach(btn=>{
                const count=occupied.filter(value=>value===btn.dataset.valor).length;
                const passed=hourAlreadyPassed(date,btn.dataset.valor)&&btn.dataset.valor!==slotToKeep;
                btn.disabled=passed;
                btn.classList.remove("ocupada");
                btn.classList.toggle("con-citas",count>0);
                btn.dataset.citasExistentes=String(count);
                btn.title=passed?"Este horario ya pasó":count>0?`Ya existe ${count} ${count===1?"cita":"citas"} a esta hora. Puedes seleccionar este horario.`:"Horario disponible";
                btn.style.backgroundColor=passed?"#e2e8f0":"";
                btn.style.color=passed?"#94a3b8":"";
                btn.style.cursor=passed?"not-allowed":"pointer";
                if(btn.dataset.valor===slotToKeep&&!btn.disabled)btn.classList.add("seleccionada");
            });
            $("mod-cita-hora-admin").value=oldTime||originalSlot||"";
        }catch(err){
            console.error(err);
            buttons.forEach(btn=>{
                const passed=hourAlreadyPassed(date,btn.dataset.valor)&&btn.dataset.valor!==slotToKeep;
                btn.disabled=passed;
                btn.classList.remove("ocupada","con-citas");
                btn.title=passed?"Este horario ya pasó":"No se pudo consultar cuántas citas existen";
                btn.style.cursor=passed?"not-allowed":"pointer";
                btn.style.backgroundColor=passed?"#e2e8f0":"";
                btn.style.color=passed?"#94a3b8":"";
            });
        }
    }

    async function saveModify(e) {
        e.preventDefault();
        const id=$("mod-cita-id-admin").value, date=$("mod-cita-fecha-admin").value;
        const time=$("mod-cita-hora-admin").value, serviceId=$("mod-cita-servicio-admin").value;
        const doctor=$("mod-cita-odontologo-admin").value||"1";
        const feedback=$("feedback-modificar-admin"), btn=$("btnGuardarModificacionAdmin");
        if(!date||!time||!serviceId){feedback.textContent="Completa los campos y selecciona un horario.";return;}
        try{
            btn.disabled=true;feedback.textContent="Guardando cambios...";
            let existingCount=0;
            try{
                const appointmentsAtDate=await fetchAppointmentsForDoctor(date,doctor,id);
                existingCount=appointmentCountAtTime(appointmentsAtDate,time);
            }catch(lookupError){
                console.warn("No se pudo consultar el número de citas en este horario:",lookupError);
            }
            if(existingCount>0){
                feedback.textContent=`Aviso: ya existe ${existingCount} ${existingCount===1?"cita":"citas"} a esta hora. Se permitirá guardar el cambio.`;
                feedback.style.color="#9a6700";
            }
            if(hourAlreadyPassed(date,time)){
                feedback.textContent="Ese horario ya pasó. Selecciona otro.";
                feedback.style.color="#dc2626";return;
            }
            const {error}=await client.from("Citas").update({
                servicio:Number(serviceId),odontologo:Number(doctor),fecha_hora:`${date}T${time}`
            }).eq("id",id);
            if(error)throw error;
            $("modalModificarCitaAdmin").style.display="none";
            await loadData();notice("Cita modificada correctamente.");
        }catch(err){
            console.error(err);

    if (
        err.code === "23505" &&
        err.message.includes("idx_cita_unica_1_dia")
    ) {
        feedback.textContent = "No se pudo modificar: un paciente no puede tener dos citas en un día.";
    } else {
        feedback.textContent = "No se pudo modificar: " + err.message;
    }

    feedback.style.color = "#dc2626";
        }
        finally{btn.disabled=false;}
    }

    function openCancel(id){idCancelar=id;$("modalCancelarCitaAdmin").style.display="flex";}
    function closeCancel(){$("modalCancelarCitaAdmin").style.display="none";idCancelar=null;}
    function openConfirm(id){idConfirmar=id;$("modalConfirmarCitaAdmin").style.display="flex";}
    function closeConfirm(){$("modalConfirmarCitaAdmin").style.display="none";idConfirmar=null;}

    async function updateState(id,state) {
        const {error}=await client.from("Citas").update({estado:state}).eq("id",id);
        if(error)throw error;
        await loadData();
    }
    
    // Comprobante compartido.
function descargarComprobante(id, paciente, servicio, fecha, hora, costo) {
        // Si el botón entrega solo el ID, recuperar los datos desde la cita cargada.
        if (paciente === undefined) {
            const cita = citas.find(c => String(c.id) === String(id));
            if (!cita) {
                notice("No se encontró la cita para generar el comprobante.", true);
                return;
            }

            const [fechaParte = "", horaCompleta = ""] = String(cita.fecha_hora || "").split("T");
            const [anio = "", mes = "", dia = ""] = fechaParte.split("-");
            const [horas = "00", minutos = "00"] = horaCompleta.split(":");
            const servicioCita = service(cita.servicio);

            paciente = patientName(cita.paciente);
            servicio = servicioCita?.nombre || "Servicio";
            fecha = `${dia}/${mes}/${anio}`;
            hora = `${pad(parseInt(horas, 10))}:${pad(parseInt(minutos, 10))}`;
            costo = Number(servicioCita?.costo || 0).toFixed(2);
        }

        if (typeof window.generarComprobanteCita !== "function") {
            notice("No se cargó comprobante.js. Revisa su inclusión en el HTML.", true);
            return;
        }

        window.generarComprobanteCita({
            id,
            paciente,
            servicio,
            fecha,
            hora,
            costo,
            odontologo: "Dra. Virginia Hernández Sánchez"
        });
    }

    function bindEvents() {
        $("searchAppointment")?.addEventListener("input",render);
        $("filterService")?.addEventListener("change",render);
        $("filterStatus")?.addEventListener("change",render);
        $("clearFilters")?.addEventListener("click",()=>{
            $("searchAppointment").value="";$("filterService").value="";$("filterStatus").value="";
            render();
        });
        $("prevMonth")?.addEventListener("click",()=>{month.setMonth(month.getMonth()-1);renderCalendar();});
        $("nextMonth")?.addEventListener("click",()=>{month.setMonth(month.getMonth()+1);renderCalendar();});
        $("todayMonth")?.addEventListener("click",()=>{month=new Date(new Date().getFullYear(),new Date().getMonth(),1);selectedDate=localISO(new Date());render();});
        $("calendar")?.addEventListener("click",e=>{
            const day=e.target.closest("[data-date]");if(day)selectDate(day.dataset.date);
        });
        document.querySelector('[data-action="newAppointment"]')?.addEventListener("click",openNewAppointment);
        $("closeModalNuevaCita")?.addEventListener("click",closeNewAppointment);
        $("formNuevaCita")?.addEventListener("submit",saveNewAppointment);
        $("btn-mostrar-calendario")?.addEventListener("click",()=>{
            const cal=$("calendario-flotante");cal.style.display=cal.style.display==="none"?"block":"none";
        });
        $("prev-month")?.addEventListener("click",()=>{newCalMonth.setMonth(newCalMonth.getMonth()-1);renderNewDateCalendar();});
        $("next-month")?.addEventListener("click",()=>{newCalMonth.setMonth(newCalMonth.getMonth()+1);renderNewDateCalendar();});
        $("cita-odontologo")?.addEventListener("change",async()=>{
            $("cita-hora").value = "";
            $("horarios-contenedor")?.querySelectorAll(".btn-hora")
                .forEach(x=>x.classList.remove("seleccionada"));
            await checkNewSlots();
        });
        $("cita-servicio")?.addEventListener("change",()=>{
            const selected=$("cita-servicio").value;
            const item=service(selected);
            const cost=$("costo-cita-clicitas");
            if(cost) cost.textContent=money(item?.costo)+" MXN";
        });
        $("formModificarCitaAdmin")?.addEventListener("submit",saveModify);
        $("cita-odontologo")?.addEventListener("change",async()=>{
            $("cita-fecha").value="";$("cita-hora").value="";
            $("texto-fecha-seleccionada").textContent="Selecciona una fecha";
            $("horarios-contenedor").innerHTML="<p>Consultando horarios...</p>";
            await loadDoctorSchedules("cita-odontologo","new");
            renderNewDateCalendar();renderNewHours();
        });
        $("mod-cita-odontologo-admin")?.addEventListener("change",async()=>{
            $("mod-cita-hora-admin").value="";
            const date=$("mod-cita-fecha-admin").value;
            await loadDoctorSchedules("mod-cita-odontologo-admin","modify");
            if(date){renderModifyCalendar(date);await renderModifyHours(date,modifyingId,null);}
        });
        $("mod-cita-servicio-admin")?.addEventListener("change",()=>{
            $("costo-mod-cita-admin").textContent=money(service($("mod-cita-servicio-admin").value)?.costo);
        });
        $("btn-mostrar-calendario-mod-admin")?.addEventListener("click",()=>{
            const cal=$("calendario-flotante-mod-admin");cal.style.display=cal.style.display==="none"?"block":"none";
        });
        $("prev-month-mod-admin")?.addEventListener("click",()=>{modifyMonth.setMonth(modifyMonth.getMonth()-1);renderModifyCalendar($("mod-cita-fecha-admin").value);});
        $("next-month-mod-admin")?.addEventListener("click",()=>{modifyMonth.setMonth(modifyMonth.getMonth()+1);renderModifyCalendar($("mod-cita-fecha-admin").value);});
        $("btnConfirmarCancelacionAdmin")?.addEventListener("click",async()=>{
            if(!idCancelar)return;
            const btn=$("btnConfirmarCancelacionAdmin");btn.disabled=true;
            try{await updateState(idCancelar,"CANCELADA");closeCancel();notice("Cita cancelada correctamente.");}
            catch(e){notice("No se pudo cancelar: "+e.message,true);}
            finally{btn.disabled=false;}
        });
        $("btnAceptarConfirmacionAdmin")?.addEventListener("click",async()=>{
            if(!idConfirmar)return;
            const btn=$("btnAceptarConfirmacionAdmin");btn.disabled=true;
            try{await updateState(idConfirmar,"CONFIRMADA");closeConfirm();notice("Cita confirmada correctamente.");}
            catch(e){notice("No se pudo confirmar: "+e.message,true);}
            finally{btn.disabled=false;}
        });
        document.addEventListener("click",e=>{
            const action=e.target.closest("[data-action]");
            if(action){
                const id=action.dataset.id;
                if(action.dataset.action==="edit")openModify(id);
                if(action.dataset.action==="cancel")openCancel(id);
                if(action.dataset.action==="confirm")openConfirm(id);
                if(action.dataset.action==="descargarComprobante")descargarComprobante(id);
            }
            if(e.target.id==="calendar"||e.target.closest("#calendar"))return;
        });
        $("modalModificarCitaAdmin")?.addEventListener("click",e=>{if(e.target.id==="modalModificarCitaAdmin")e.currentTarget.style.display="none";});
        $("modalCancelarCitaAdmin")?.addEventListener("click",e=>{if(e.target.id==="modalCancelarCitaAdmin")closeCancel();});
        $("modalConfirmarCitaAdmin")?.addEventListener("click",e=>{if(e.target.id==="modalConfirmarCitaAdmin")closeConfirm();});
        $("modalNuevaCita")?.addEventListener("click",e=>{if(e.target.id==="modalNuevaCita")closeNewAppointment();});
    }

    document.addEventListener("DOMContentLoaded",async()=>{
        bindEvents();
        // Selector de fecha de nacimiento del modal original, conservado por compatibilidad.
        const year=$("pac-fecha-anio"), monthSelect=$("pac-fecha-mes"), daySelect=$("pac-fecha-dia");
        if(year&&monthSelect&&daySelect){
            const current=new Date().getFullYear();
            for(let y=current;y>=current-100;y--){const o=document.createElement("option");o.value=y;o.textContent=y;year.appendChild(o);}
            const updateDays=()=>{
                const old=daySelect.value;daySelect.innerHTML='<option value="" disabled selected>Día</option>';
                if(!year.value||!monthSelect.value)return;
                const max=new Date(Number(year.value),Number(monthSelect.value),0).getDate();
                for(let d=1;d<=max;d++){const o=document.createElement("option");o.value=pad(d);o.textContent=d;daySelect.appendChild(o);}
                if(old&&Number(old)<=max)daySelect.value=old;
                $("pac-fecha").value=year.value&&monthSelect.value&&daySelect.value?`${year.value}-${monthSelect.value}-${daySelect.value}`:"";
            };
            year.addEventListener("change",updateDays);monthSelect.addEventListener("change",updateDays);
            daySelect.addEventListener("change",()=>{$("pac-fecha").value=`${year.value}-${monthSelect.value}-${daySelect.value}`;});
        }
        try{await loadData();}
        catch(e){console.error("Error al cargar citas desde Supabase:",e);notice("No se pudieron cargar los registros: "+e.message,true);}
    });

    // Exponer los controles que usa el HTML original de los modales.
    window.abrirModalCita = openNewAppointment;
    window.cerrarModalCita = closeNewAppointment;
    window.cerrarModalModificarAdmin = () => { $("modalModificarCitaAdmin").style.display="none"; };
    window.abrirModalModificarAdmin = openModify;
    window.abrirModalCancelarAdmin = openCancel;
    window.cerrarModalCancelarAdmin = closeCancel;
    window.abrirModalConfirmarAdmin = openConfirm;
    window.cerrarModalConfirmarAdmin = closeConfirm;
})();
