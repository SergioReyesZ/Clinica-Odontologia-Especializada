/*
 * Agenda exclusiva del odontólogo.
 * Consulta únicamente citas asignadas al odontólogo autenticado.
 * Acciones disponibles: imprimir comprobante y agregar/editar descripción.
 */
let citasOdontologoCache = [];
let pacientesOdontologoCache = [];
let serviciosOdontologoCache = [];
let fechaAgendaOdontologo = new Date();

// ==========================================
 // AGENDA DEL ODONTÓLOGO: MISMA PRESENTACIÓN QUE ADMIN
 // Mantiene el alcance de consulta exclusivamente a sus propias citas.
 // ==========================================

let descripcionCitaActiva = null;

function fechaLocalOdontologo(fecha) {
    const f = new Date(fecha);
    return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
}

function normalizarTextoOdontologo(texto) {
    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function horaLocalOdontologo(fecha) {
    if (!fecha) return "";
    const coincidencia = String(fecha).match(/T(\d{2}):(\d{2})/);
    return coincidencia ? `${coincidencia[1]}:${coincidencia[2]}` : "";
}

function crearElementoOdontologo(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);
    if (clase) elemento.className = clase;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
}

async function obtenerFotoPacienteOdontologo(avatar) {
    if (!avatar) return null;
    let ruta = avatar;

    if (avatar.startsWith("http")) {
        try {
            const url = new URL(avatar);
            const marcador = "/avatares_pacientes/";
            const posicion = url.pathname.indexOf(marcador);
            if (posicion === -1) return avatar;
            ruta = decodeURIComponent(url.pathname.substring(posicion + marcador.length));
        } catch (error) {
            console.error("Error procesando fotografía:", error);
            return null;
        }
    }

    const { data, error } = await client.storage
        .from("avatares_pacientes")
        .createSignedUrl(ruta, 3600);

    if (error) {
        console.error("Error obteniendo fotografía:", error);
        return null;
    }
    return data.signedUrl;
}

async function inicializarAgendaOdontologo() {
    const lista = document.getElementById("lista-citas-agenda");
    const filtroServicio = document.getElementById("filtro-servicio-citas");
    if (!lista || !filtroServicio || typeof client === "undefined") return;

    lista.textContent = "Cargando tus citas...";

    try {
        const contexto = await window.odontologoAccessReady;
        if (!contexto) return;

        const odontologoId = contexto.odontologoId;
        const { data: citas, error: errorCitas } = await client
            .from("Citas")
            .select("id, fecha_hora, estado, paciente, servicio, odontologo, descripcion")
            .eq("odontologo", odontologoId)
            .order("fecha_hora", { ascending: true });

        if (errorCitas) throw errorCitas;
        citasOdontologoCache = citas || [];

        const idsPacientes = [...new Set(citasOdontologoCache.map(c => c.paciente).filter(Boolean))];

        if (idsPacientes.length) {
            const { data: pacientes, error: errorPacientes } = await client
                .from("Pacientes")
                .select("id, nombre, apellido, avatar")
                .in("id", idsPacientes);
            if (errorPacientes) throw errorPacientes;
            pacientesOdontologoCache = pacientes || [];
        } else {
            pacientesOdontologoCache = [];
        }

        const { data: servicios, error: errorServicios } = await client
            .from("Servicios")
            .select("id, nombre, costo")
            .order("nombre", { ascending: true });
        if (errorServicios) throw errorServicios;
        serviciosOdontologoCache = servicios || [];

        pacientesOdontologoCache = await Promise.all(
            pacientesOdontologoCache.map(async paciente => ({
                ...paciente,
                avatarUrl: await obtenerFotoPacienteOdontologo(paciente.avatar)
            }))
        );

        filtroServicio.innerHTML = '<option value="">Todos los servicios</option>';
        serviciosOdontologoCache.forEach(servicio => {
            const opcion = document.createElement("option");
            opcion.value = servicio.id;
            opcion.textContent = servicio.nombre;
            filtroServicio.appendChild(opcion);
        });

        actualizarCitasVisiblesOdontologo(fechaAgendaOdontologo);
        actualizarConteoCitasPorDiaOdontologo();
        console.log("Agenda del odontólogo cargada correctamente.");
    } catch (error) {
        console.error("Error cargando agenda del odontólogo:", error);
        lista.textContent = "No se pudieron cargar tus citas.";
        const contador = document.getElementById("contador-citas-agenda");
        if (contador) contador.textContent = "Error al consultar";
    }
}

// Días con citas que coinciden con los filtros: se resaltan tanto en el calendario
// mensual flotante como en la cinta semanal, igual que en adminDashboard.
function obtenerFechasCoincidentesOdontologo() {
    const buscador = document.getElementById("buscar-paciente");
    const filtro = document.getElementById("filtro-servicio-citas");
    const q = normalizarTextoOdontologo(buscador?.value || "");
    const servicioSeleccionado = filtro?.value || "";
    const fechas = new Set();

    if (!q && !servicioSeleccionado) return fechas;

    citasOdontologoCache.forEach(cita => {
        if (!cita.fecha_hora || String(cita.estado || "").toUpperCase() === "CANCELADA") return;
        if (servicioSeleccionado && String(cita.servicio) !== String(servicioSeleccionado)) return;

        const paciente = pacientesOdontologoCache.find(p => String(p.id) === String(cita.paciente));
        const servicio = serviciosOdontologoCache.find(s => String(s.id) === String(cita.servicio));
        const nombrePaciente = `${paciente?.nombre || ""} ${paciente?.apellido || ""}`;
        const nombreServicio = servicio?.nombre || "";

        if (!q ||
            normalizarTextoOdontologo(nombrePaciente).includes(q) ||
            normalizarTextoOdontologo(nombreServicio).includes(q)) {
            fechas.add(fechaLocalOdontologo(cita.fecha_hora));
        }
    });
    return fechas;
}

function actualizarResaltadoCalendarioOdontologo() {
    const fechas = obtenerFechasCoincidentesOdontologo();
    const contenedorMes = document.getElementById("agenda-dias-calendario");
    const etiquetaMes = document.getElementById("agenda-mes-anio");

    if (contenedorMes && etiquetaMes) {
        const partes = normalizarTextoOdontologo(etiquetaMes.textContent).match(/([a-zñ]+)\s+(\d{4})/);
        const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
            "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
        if (partes) {
            const mes = meses.indexOf(partes[1]);
            const anio = Number(partes[2]);
            contenedorMes.querySelectorAll(".cal-day").forEach(btn => {
                const dia = Number(btn.textContent.trim());
                if (mes < 0 || !dia) return;
                const iso = `${anio}-${String(mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
                btn.dataset.fecha = iso;
                btn.classList.toggle("coincide-busqueda", fechas.has(iso));
                btn.title = fechas.has(iso) ? "Hay citas que coinciden con la búsqueda" : "";
            });
        }
    }

    const cinta = document.getElementById("contenedor-dias");
    if (cinta) {
        [...cinta.querySelectorAll(".dia")].forEach((dia, index) => {
            const fecha = new Date(fechaAgendaOdontologo);
            fecha.setDate(fecha.getDate() + index - 3);
            const iso = fechaLocalOdontologo(fecha);
            dia.dataset.fecha = iso;
            dia.classList.toggle("tiene-coincidencias", fechas.has(iso));
            dia.title = fechas.has(iso) ? "Hay citas que coinciden con la búsqueda" : "";
        });
    }
}

function actualizarConteoCitasPorDiaOdontologo() {
    const cinta = document.getElementById("contenedor-dias");
    if (!cinta || !fechaAgendaOdontologo) return;

    [...cinta.querySelectorAll(".dia")].forEach((dia, index) => {
        const fecha = new Date(fechaAgendaOdontologo);
        fecha.setHours(0, 0, 0, 0);
        fecha.setDate(fecha.getDate() + index - 3);
        const fechaISO = fechaLocalOdontologo(fecha);
        const cantidad = citasOdontologoCache.filter(cita =>
            cita.fecha_hora &&
            fechaLocalOdontologo(cita.fecha_hora) === fechaISO &&
            String(cita.estado || "").toUpperCase() !== "CANCELADA"
        ).length;

        let etiqueta = dia.querySelector(".cantidad-citas-dia");
        if (fechaISO === fechaLocalOdontologo(fechaAgendaOdontologo) || cantidad === 0) {
            if (etiqueta) etiqueta.remove();
        } else {
            if (!etiqueta) {
                etiqueta = document.createElement("span");
                etiqueta.className = "cantidad-citas-dia";
                dia.insertBefore(etiqueta, dia.firstChild);
            }
            const texto = `${cantidad} ${cantidad === 1 ? "cita" : "citas"}`;
            // Evita disparar el MutationObserver indefinidamente si el texto no cambió.
            if (etiqueta.textContent !== texto) {
                etiqueta.textContent = texto;
            }
        }
        dia.dataset.fecha = fechaISO;
    });
}

function instalarObservadoresAgendaOdontologo() {
    ["agenda-dias-calendario", "contenedor-dias"].forEach(id => {
        const nodo = document.getElementById(id);
        if (!nodo || nodo.dataset.resaltadoObserver === "true") return;
        const observer = new MutationObserver(() => {
            actualizarResaltadoCalendarioOdontologo();
            actualizarConteoCitasPorDiaOdontologo();
        });
        observer.observe(nodo, { childList: true, subtree: true });
        nodo.dataset.resaltadoObserver = "true";
    });
}

function cerrarMenusCitasOdontologo() {
    document.querySelectorAll(".opciones-menu-cita-admin.abierto")
        .forEach(menu => menu.classList.remove("abierto"));
}

function abrirMenuAccionesOdontologo(btnMenu, opcionesMenu) {
    const estabaAbierto = opcionesMenu.classList.contains("abierto");
    cerrarMenusCitasOdontologo();
    if (estabaAbierto) return;

    if (!opcionesMenu.isConnected) document.body.appendChild(opcionesMenu);
    opcionesMenu.style.visibility = "hidden";
    opcionesMenu.classList.add("abierto");

    const rect = btnMenu.getBoundingClientRect();
    const alto = opcionesMenu.offsetHeight;
    const ancho = opcionesMenu.offsetWidth;
    const espacioAbajo = window.innerHeight - rect.bottom;
    const top = (espacioAbajo >= alto + 10 || espacioAbajo >= rect.top)
        ? Math.min(rect.bottom + 6, window.innerHeight - alto - 10)
        : Math.max(10, rect.top - alto - 6);
    const left = Math.max(10, Math.min(rect.right - ancho, window.innerWidth - ancho - 10));

    Object.assign(opcionesMenu.style, {
        position: "fixed",
        top: `${top}px`,
        left: `${left}px`,
        right: "auto",
        zIndex: "100000",
        visibility: "visible"
    });
}

function abrirModalDescripcionOdontologo(cita) {
    const modal = document.getElementById("modalDescripcionCita");
    const textarea = document.getElementById("textoDescripcionCita");
    const feedback = document.getElementById("feedbackDescripcionCita");
    if (!modal || !textarea) return;

    descripcionCitaActiva = cita;
    textarea.value = cita.descripcion || "";
    if (feedback) feedback.textContent = "";
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
    setTimeout(() => textarea.focus(), 0);
}

function cerrarModalDescripcionOdontologo() {
    const modal = document.getElementById("modalDescripcionCita");
    if (modal) modal.style.display = "none";
    document.body.style.overflow = "";
    descripcionCitaActiva = null;
}

async function guardarDescripcionOdontologo(event) {
    event.preventDefault();
    if (!descripcionCitaActiva) return;

    const boton = document.getElementById("guardarDescripcionCita");
    const feedback = document.getElementById("feedbackDescripcionCita");
    const campoDescripcion = document.getElementById("textoDescripcionCita");
    const descripcion = campoDescripcion?.value.trim() || "";
    const contexto = await window.odontologoAccessReady;
    if (!contexto) {
        if (feedback) feedback.textContent = "No se pudo validar tu sesión. Vuelve a iniciar sesión.";
        return;
    }
    if (!boton) {
        if (feedback) feedback.textContent = "No se encontró el botón para guardar.";
        return;
    }

    boton.disabled = true;
    boton.textContent = "Guardando...";
    if (feedback) feedback.textContent = "";

    try {
        const { data, error } = await client.rpc(
    "actualizar_descripcion_cita",
    {
        p_cita_id: String(descripcionCitaActiva.id),
        p_descripcion: descripcion
    }
);

if (error) throw error;

if (!data || !data.id) {
    throw new Error("No se pudo confirmar el guardado de la descripción.");
}

        const citaActualizada = citasOdontologoCache.find(c => String(c.id) === String(data.id));
        if (citaActualizada) citaActualizada.descripcion = data.descripcion ?? descripcion;

        if (feedback) feedback.textContent = "Descripción guardada correctamente.";
        actualizarCitasVisiblesOdontologo(fechaAgendaOdontologo);
        setTimeout(cerrarModalDescripcionOdontologo, 650);
    } catch (error) {
        console.error("Error guardando descripción de la cita:", error);
        if (feedback) feedback.textContent = error.message || "No se pudo guardar la descripción.";
    } finally {
        boton.disabled = false;
        boton.innerHTML = "Guardar descripción";
    }
}

function actualizarCitasVisiblesOdontologo(fecha) {
    const lista = document.getElementById("lista-citas-agenda");
    const contador = document.getElementById("contador-citas-agenda");
    const titulo = document.getElementById("titulo-citas-dia");
    const filtroServicio = document.getElementById("filtro-servicio-citas");
    const buscador = document.getElementById("buscar-paciente");
    if (!lista) return;

    const fechaNuevaISO = fechaLocalOdontologo(fecha);
    const fechaAnteriorISO = fechaLocalOdontologo(fechaAgendaOdontologo);

    if (fechaNuevaISO !== fechaAnteriorISO) {
        if (buscador) buscador.value = "";
        if (filtroServicio) filtroServicio.value = "";
        const limpiar = document.getElementById("limpiar-busqueda");
        if (limpiar) limpiar.hidden = true;
    }

    fechaAgendaOdontologo = new Date(fecha);
    const fechaBuscada = fechaLocalOdontologo(fechaAgendaOdontologo);
    const servicioSeleccionado = filtroServicio?.value || "";
    const busqueda = normalizarTextoOdontologo(buscador?.value || "");

    const citasDelDia = citasOdontologoCache.filter(cita =>
        cita.fecha_hora &&
        fechaLocalOdontologo(cita.fecha_hora) === fechaBuscada &&
        String(cita.estado || "").toUpperCase() !== "CANCELADA"
    );

    const citasFiltradas = citasDelDia.filter(cita => {
        if (servicioSeleccionado && String(cita.servicio) !== String(servicioSeleccionado)) return false;

        const paciente = pacientesOdontologoCache.find(p => String(p.id) === String(cita.paciente));
        const servicio = serviciosOdontologoCache.find(s => String(s.id) === String(cita.servicio));
        const nombrePaciente = paciente ? `${paciente.nombre || ""} ${paciente.apellido || ""}` : "Paciente no encontrado";
        const nombreServicio = servicio ? servicio.nombre : "Servicio no encontrado";

        if (busqueda && !(
            normalizarTextoOdontologo(nombrePaciente).includes(busqueda) ||
            normalizarTextoOdontologo(nombreServicio).includes(busqueda)
        )) return false;
        return true;
    }).sort((a, b) => new Date(a.fecha_hora) - new Date(b.fecha_hora));

    if (titulo) titulo.textContent = "Citas del día";
    if (contador) {
        contador.textContent = `Total del día: ${citasDelDia.length} ${citasDelDia.length === 1 ? "cita" : "citas"} (sin canceladas) · Mostrando: ${citasFiltradas.length}`;
        contador.title = `${citasDelDia.length} citas registradas para este día, incluyendo pendientes, confirmadas y terminadas. Las canceladas no se cuentan.`;
    }

    lista.innerHTML = "";
    actualizarResaltadoCalendarioOdontologo();
    actualizarConteoCitasPorDiaOdontologo();

    if (!citasFiltradas.length) {
        const mensaje = crearElementoOdontologo("p", "", "No hay citas que coincidan con los filtros seleccionados.");
        Object.assign(mensaje.style, { textAlign: "center", padding: "25px 15px", color: "#777" });
        lista.appendChild(mensaje);
        return;
    }

    citasFiltradas.forEach(cita => {
        const paciente = pacientesOdontologoCache.find(p => String(p.id) === String(cita.paciente));
        const servicio = serviciosOdontologoCache.find(s => String(s.id) === String(cita.servicio));
        const nombrePaciente = paciente ? `${paciente.nombre || ""} ${paciente.apellido || ""}`.trim() : "Paciente no encontrado";
        const nombreServicio = servicio ? servicio.nombre : "Servicio no encontrado";
        const horaInicio = horaLocalOdontologo(cita.fecha_hora);
        const partesHora = String(cita.fecha_hora).match(/T(\d{2}):(\d{2})/);
        let horaFin = "";

        if (partesHora) {
            let minutos = parseInt(partesHora[1], 10) * 60 + parseInt(partesHora[2], 10) + 30;
            minutos %= 24 * 60;
            horaFin = `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
        }

        const iniciales = nombrePaciente.split(/\s+/).filter(Boolean).slice(0, 2)
            .map(p => p.charAt(0).toUpperCase()).join("");
        const estado = String(cita.estado || "PENDIENTE").toUpperCase();
        const clasesEstado = { PENDIENTE: "pendiente", CONFIRMADA: "confirmada", CANCELADA: "cancelada", TERMINADA: "terminada" };
        const tarjeta = crearElementoOdontologo("div", "citas-pacientes");

        const bloqueHoraPaciente = crearElementoOdontologo("div", "hora-paciente");
        const bloqueHora = crearElementoOdontologo("div", "hora");
        bloqueHora.append(
            crearElementoOdontologo("p", "titulo", horaInicio),
            crearElementoOdontologo("p", "", horaFin)
        );
        const separador = crearElementoOdontologo("hr", "separador-vertical");
        const bloquePaciente = crearElementoOdontologo("div", "paciente");
        const foto = crearElementoOdontologo("div", "foto-paciente");

        if (paciente?.avatarUrl) {
            const imagen = document.createElement("img");
            imagen.src = paciente.avatarUrl;
            imagen.alt = `Foto de ${nombrePaciente}`;
            imagen.className = "imagen-paciente-agenda";
            imagen.onerror = () => {
                imagen.remove();
                foto.innerHTML = "";
                foto.appendChild(crearElementoOdontologo("p", "", iniciales || "P"));
            };
            foto.appendChild(imagen);
        } else {
            foto.appendChild(crearElementoOdontologo("p", "", iniciales || "P"));
        }

        const datos = crearElementoOdontologo("div", "nombre-servicio");
        datos.append(
            crearElementoOdontologo("p", "titulo", nombrePaciente),
            crearElementoOdontologo("p", "", nombreServicio)
        );
        bloquePaciente.append(foto, datos);
        bloqueHoraPaciente.append(bloqueHora, separador, bloquePaciente);

        const bloqueEstado = crearElementoOdontologo("div", "estado-info");
        const botonEstado = crearElementoOdontologo("button", `btn estado ${clasesEstado[estado] || "pendiente"}`, estado);
        botonEstado.type = "button";
        botonEstado.disabled = true;
        bloqueEstado.appendChild(botonEstado);

        // El odontólogo solo dispone de estas dos acciones.
        const menuAcciones = document.createElement("div");
        menuAcciones.className = "menu-acciones-cita-admin";

        const btnMenu = document.createElement("button");
        btnMenu.type = "button";
        btnMenu.className = "btn-menu-cita-admin";
        btnMenu.innerHTML = '<i class="bi bi-three-dots-vertical"></i>';
        btnMenu.setAttribute("aria-label", "Opciones de la cita");

        const opcionesMenu = document.createElement("div");
        opcionesMenu.className = "opciones-menu-cita-admin menu-flotante-admin";

        const btnDescripcion = document.createElement("button");
        btnDescripcion.type = "button";
        btnDescripcion.innerHTML = `<i class="bi bi-journal-text"></i> ${cita.descripcion ? "Editar descripción" : "Agregar descripción"}`;

        const btnComprobante = document.createElement("button");
        btnComprobante.type = "button";
        btnComprobante.innerHTML = '<i class="bi bi-file-earmark-pdf"></i> Imprimir comprobante';

        btnMenu.addEventListener("click", e => {
            e.stopPropagation();
            abrirMenuAccionesOdontologo(btnMenu, opcionesMenu);
        });

        btnDescripcion.addEventListener("click", () => {
            opcionesMenu.classList.remove("abierto");
            abrirModalDescripcionOdontologo(cita);
        });

        btnComprobante.addEventListener("click", () => {
            opcionesMenu.classList.remove("abierto");
            const fechaPartes = String(cita.fecha_hora).split("T")[0].split("-");
            const fechaTexto = `${fechaPartes[2]}/${fechaPartes[1]}/${fechaPartes[0]}`;
            const usuario = window.odontologoActual?.usuario;
            const nombreOdontologo = usuario
                ? `${usuario.nombre || ""} ${usuario.apellido || ""}`.trim()
                : "Odontólogo";

            if (typeof window.imprimirComprobanteOdontologo === "function") {
                window.imprimirComprobanteOdontologo(cita, {
                    paciente: nombrePaciente,
                    odontologo: nombreOdontologo,
                    servicio: nombreServicio,
                    fecha: fechaTexto,
                    hora: horaLocalOdontologo(cita.fecha_hora),
                    costo: servicio?.costo || 0
                });
            } else if (typeof window.generarComprobanteCita === "function") {
                window.generarComprobanteCita({
                    id: cita.id,
                    paciente: nombrePaciente,
                    servicio: nombreServicio,
                    fecha: fechaTexto,
                    hora: horaLocalOdontologo(cita.fecha_hora),
                    costo: servicio?.costo || 0,
                    odontologo: nombreOdontologo
                });
            } else {
                alert("No se cargó la función para imprimir comprobantes.");
            }
        });

        opcionesMenu.append(btnDescripcion, btnComprobante);
        menuAcciones.appendChild(btnMenu);
        bloqueEstado.appendChild(menuAcciones);
        tarjeta.append(bloqueHoraPaciente, bloqueEstado);
        lista.appendChild(tarjeta);
    });
}

// La navegación de calendario compartida (dashCitas.js) llama esta función.
window.actualizarCitasVisibles = actualizarCitasVisiblesOdontologo;

document.addEventListener("click", cerrarMenusCitasOdontologo);
window.addEventListener("scroll", cerrarMenusCitasOdontologo, true);
window.addEventListener("resize", cerrarMenusCitasOdontologo);

document.addEventListener("DOMContentLoaded", async () => {
    const filtroServicio = document.getElementById("filtro-servicio-citas");
    const buscador = document.getElementById("buscar-paciente");
    const limpiarBusqueda = document.getElementById("limpiar-busqueda");

    filtroServicio?.addEventListener("change", () => {
        actualizarCitasVisiblesOdontologo(fechaAgendaOdontologo);
        actualizarResaltadoCalendarioOdontologo();
    });

    buscador?.addEventListener("input", () => {
        actualizarCitasVisiblesOdontologo(fechaAgendaOdontologo);
        actualizarResaltadoCalendarioOdontologo();
        if (limpiarBusqueda) limpiarBusqueda.hidden = !buscador.value;
    });

    limpiarBusqueda?.addEventListener("click", () => {
        if (buscador) {
            buscador.value = "";
            buscador.focus();
        }
        limpiarBusqueda.hidden = true;
        actualizarCitasVisiblesOdontologo(fechaAgendaOdontologo);
        actualizarResaltadoCalendarioOdontologo();
    });

    document.getElementById("cerrarModalDescripcion")
        ?.addEventListener("click", cerrarModalDescripcionOdontologo);
    document.getElementById("formDescripcionCita")
        ?.addEventListener("submit", guardarDescripcionOdontologo);
    document.getElementById("modalDescripcionCita")
        ?.addEventListener("click", e => {
            if (e.target.id === "modalDescripcionCita") cerrarModalDescripcionOdontologo();
        });

    instalarObservadoresAgendaOdontologo();
    await inicializarAgendaOdontologo();
});
