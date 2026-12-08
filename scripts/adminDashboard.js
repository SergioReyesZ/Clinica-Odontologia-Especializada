
// --- FUNCIONES PARA ABRIR Y CERRAR MODALES ---
function abrirModalCita() {
    document.getElementById('modalNuevaCita').style.display = 'flex';
    cargarSelectsModalCita();

}
function cerrarModalCita() {
    document.getElementById('modalNuevaCita').style.display = 'none';
    document.getElementById('formNuevaCita').reset();
    document.getElementById('feedback-cita').textContent = '';
    document.getElementById('texto-fecha-seleccionada').textContent = 'Selecciona una fecha';
    document.getElementById('calendario-flotante').style.display = 'none';
}

function abrirModalPaciente() {
    document.getElementById('modalPaciente').style.display = 'flex';

    // Limitar la fecha máxima a hoy
    const inputFecha = document.getElementById('pac-fecha');
    if (inputFecha) {
        inputFecha.max = new Date().toISOString().split('T')[0];
    }
}
function cerrarModalPaciente() {
    document.getElementById('modalPaciente').style.display = 'none';
    document.getElementById('formNuevoPaciente').reset();
    document.getElementById('feedback-paciente').textContent = '';
}

// ==========================================
// LÓGICA DE ENVÍO Y MANEJO DE MODALES
// ==========================================
document.addEventListener('DOMContentLoaded', () => {

    // 1. Guardar Cita
    const formNuevaCita = document.getElementById('formNuevaCita');
    if (formNuevaCita) {
        formNuevaCita.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btnConfirmarCita = document.getElementById('btnConfirmarCita');
            const feedbackCita = document.getElementById('feedback-cita');

            const pacienteId = document.getElementById('cita-paciente').value;
            const servicioId = document.getElementById('cita-servicio').value;
            const odontologoId = document.getElementById('cita-odontologo').value;
            const fecha = document.getElementById('cita-fecha').value;
            const hora = document.getElementById('cita-hora').value;

            if (!pacienteId || !servicioId || !odontologoId || !fecha || !hora) return;

            const fechaHora = `${fecha}T${hora}`;

            try {
                btnConfirmarCita.disabled = true;
                feedbackCita.style.color = "#3498db";
                feedbackCita.textContent = "Agendando cita...";

                const { error } = await client.from('Citas').insert([
                    {
                        fecha_hora: fechaHora,
                        estado: 'PENDIENTE',
                        paciente: parseInt(pacienteId),
                        odontologo: parseInt(odontologoId),
                        servicio: parseInt(servicioId)
                    }
                ]);

                if (error) throw error;

                feedbackCita.style.color = "#2ecc71";
                feedbackCita.textContent = "¡Cita agendada exitosamente!";
                setTimeout(() => window.location.reload(), 1000);

            } catch (error) {
                console.error("Error:", error);
                feedbackCita.style.color = "#e74c3c";
                feedbackCita.textContent = "Error al agendar: " + error.message;
            } finally {
                btnConfirmarCita.disabled = false;
            }
        });
    }

    // 2. Guardar Paciente
    
// 2. Guardar Paciente
const formNuevoPaciente = document.getElementById('formNuevoPaciente');

if (formNuevoPaciente) {
    formNuevoPaciente.addEventListener(
        'submit',
        evitarDobleEnvio(async (e) => {
            e.preventDefault();

            const feedbackPaciente =
                document.getElementById('feedback-paciente');

            const nombre =
                document.getElementById('pac-nombre').value.trim();

            const apellido =
                document.getElementById('pac-apellido').value.trim();

            const fechaNac =
                document.getElementById('pac-fecha').value;

            const sexo =
                document.getElementById('pac-sexo').value;

            // Validar nombre y apellidos
            const regexNombre =
                /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s'-]{2,30}$/;

            if (!regexNombre.test(nombre) || !regexNombre.test(apellido)) {
                feedbackPaciente.style.color = "#e74c3c";
                feedbackPaciente.textContent =
                    "El nombre y los apellidos deben contener únicamente letras.";
                return false;
            }

            if (!sexo) {
                feedbackPaciente.style.color = "#e74c3c";
                feedbackPaciente.textContent =
                    "Selecciona el género del paciente.";
                return false;
            }

            try {
                feedbackPaciente.style.color = "#3498db";
                feedbackPaciente.textContent = "Guardando paciente...";

                const {
                    data: { user },
                    error: authError
                } = await client.auth.getUser();

                if (authError) throw authError;
                if (!user) throw new Error("Sesión no encontrada.");

                const { error } = await client.from('Pacientes').insert([
                    {
                        nombre: nombre,
                        apellido: apellido,
                        fecha_nac: fechaNac || null,
                        sexo: sexo,
                        cliente: user.id
                    }
                ]);

                if (error) throw error;

                feedbackPaciente.style.color = "#2ecc71";
                feedbackPaciente.textContent =
                    "¡Paciente registrado con éxito!";

                setTimeout(() => window.location.reload(), 1000);

                // Indica al protector que el registro fue exitoso.
                // El botón permanecerá bloqueado hasta la recarga.
                return true;

            } catch (error) {
                console.error("Error al guardar paciente:", error);

                feedbackPaciente.style.color = "#e74c3c";
                feedbackPaciente.textContent =
                    "Error al guardar: " + error.message;

                return false;
            }
        }, '#btnGuardarPaciente')
    );
}


    // 3. Mostrar Calendario Oculto
    const btnMostrarCalendario = document.getElementById('btn-mostrar-calendario');
    if (btnMostrarCalendario) {
        btnMostrarCalendario.addEventListener('click', () => {
            const cal = document.getElementById('calendario-flotante');
            cal.style.display = cal.style.display === 'none' ? 'block' : 'none';
        });
    }
});

// ==========================================
// LÓGICA DEL CALENDARIO INTERACTIVO
// ==========================================
let fechaActualCal = new Date();
let mesCal = fechaActualCal.getMonth();
let añoCal = fechaActualCal.getFullYear();
let fechaSeleccionada = null;
const nombresMeses = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

function obtenerFechaLocal() {
    const ahora = new Date();
    const año = ahora.getFullYear();
    const mes = String(ahora.getMonth() + 1).padStart(2, '0');
    const dia = String(ahora.getDate()).padStart(2, '0');

    return `${año}-${mes}-${dia}`;
}

function horaYaPaso(fecha, hora) {
    if (fecha !== obtenerFechaLocal()) return false;

    const ahora = new Date();
    const [horas, minutos] = hora.split(':').map(Number);

    return ahora.getHours() * 60 + ahora.getMinutes() >=
        horas * 60 + minutos;
}

function diaSinHorarios(fecha, ultimaHora = "19:30:00") {
    if (fecha !== obtenerFechaLocal()) return false;

    const ahora = new Date();
    const [horas, minutos] = ultimaHora.split(':').map(Number);

    return ahora.getHours() * 60 + ahora.getMinutes() >=
        horas * 60 + minutos;
}

function renderizarCalendario() {
    const diasGrid = document.getElementById('dias-calendario');
    const mesAñoDisplay = document.getElementById('mes-año-display');
    const btnPrev = document.getElementById('prev-month');

    if (!diasGrid || !mesAñoDisplay || !btnPrev) return;

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    diasGrid.innerHTML = '';
    mesAñoDisplay.textContent = `${nombresMeses[mesCal]} ${añoCal}`;

    const primerDia = new Date(añoCal, mesCal, 1).getDay();
    const diasEnMes = new Date(añoCal, mesCal + 1, 0).getDate();

    for (let i = 1; i <= diasEnMes; i++) {
        const fechaIteracion = new Date(añoCal, mesCal, i);
        const diaSemana = fechaIteracion.getDay();
        const fila = Math.floor((i - 1 + primerDia) / 7) + 1;
        const columna = diaSemana + 1;
        const esPasado = fechaIteracion < hoy;
        const esFinDeSemana = diaSemana === 6 || diaSemana === 0;

        const fechaLocal = [
            fechaIteracion.getFullYear(),
            String(fechaIteracion.getMonth() + 1).padStart(2, '0'),
            String(fechaIteracion.getDate()).padStart(2, '0')
        ].join('-');

        const sinHorarios = diaSinHorarios(fechaLocal, "19:30:00");

        const div = document.createElement('div');
        div.classList.add('cal-day');
        div.textContent = i;
        div.style.gridRowStart = fila;
        div.style.gridColumnStart = columna;

        if (fechaSeleccionada && fechaIteracion.getTime() === fechaSeleccionada.getTime()) {
            div.classList.add('seleccionado');
        }

        if (esPasado || esFinDeSemana || sinHorarios) {
            div.classList.add('disabled');
        } else {
            div.addEventListener('click', () => seleccionarFechaCita(fechaIteracion, div));
        }

        diasGrid.appendChild(div);
    }
    btnPrev.disabled = (mesCal === hoy.getMonth() && añoCal === hoy.getFullYear());
}

function seleccionarFechaCita(fecha, elementoDiv) {
    fechaSeleccionada = fecha;
    document.querySelectorAll('.cal-day').forEach(el => el.classList.remove('seleccionado'));
    elementoDiv.classList.add('seleccionado');
    const d = String(fecha.getDate()).padStart(2, '0'), m = String(fecha.getMonth() + 1).padStart(2, '0'), y = fecha.getFullYear();
    const fechaFormateada = `${y}-${m}-${d}`;

    document.getElementById('cita-fecha').value = fechaFormateada;
    document.getElementById('texto-fecha-seleccionada').textContent = `${d}/${m}/${y}`;
    document.getElementById('calendario-flotante').style.display = 'none';

    document.querySelectorAll('.btn-hora').forEach(el => el.classList.remove('seleccionada'));
    document.getElementById('cita-hora').value = '';

    verificarHorariosOcupados(fechaFormateada);
}

async function verificarHorariosOcupados(fechaStr) {
    const odontologoId = document.getElementById('cita-odontologo').value || 1;
    try {
        const { data: citasOcupadas, error } = await client.rpc('obtener_horarios_ocupados', { p_fecha: fechaStr });
        if (error) throw error;

        const horasOcupadas = (citasOcupadas || [])
            .filter(c => c.odontologo === parseInt(odontologoId))
            .map(c => {
                const fechaObj = new Date(c.fecha_hora);
                const h = String(fechaObj.getUTCHours()).padStart(2, '0');
                const m = String(fechaObj.getUTCMinutes()).padStart(2, '0');
                const s = String(fechaObj.getUTCSeconds()).padStart(2, '0');
                return `${h}:${m}:${s}`;
            });

        document.querySelectorAll('.btn-hora').forEach(btn => {
            const valorHora = btn.dataset.valor;
            const fechaSeleccionada = fechaStr;

            if (
                horasOcupadas.includes(valorHora) ||
                horaYaPaso(fechaSeleccionada, valorHora)
            ) {
                btn.disabled = true;
                btn.classList.add('ocupada');
                btn.style.backgroundColor = "#e2e8f0";
                btn.style.color = "#94a3b8";
                btn.style.cursor = "not-allowed";
            } else {
                btn.disabled = false;
                btn.classList.remove('ocupada');
                btn.style.backgroundColor = "";
                btn.style.color = "";
                btn.style.cursor = "pointer";
            }
        });
    } catch (err) {
        console.error("Error al verificar horarios ocupados:", err.message);
    }
}

function renderizarHorariosDisponibles() {
    const contenedor = document.getElementById('horarios-contenedor');
    if (!contenedor) return;
    contenedor.innerHTML = '';

    const horarios = [
        { texto: "16:30", valor: "16:30:00" }, { texto: "17:00", valor: "17:00:00" },
        { texto: "17:30", valor: "17:30:00" }, { texto: "17:00", valor: "18:00:00" },
        { texto: "18:30", valor: "18:30:00" }, { texto: "19:00", valor: "19:00:00" },
        { texto: "19:30", valor: "19:30:00" }
    ];

    horarios.forEach(h => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.classList.add('btn-hora');
        btn.textContent = h.texto;
        btn.dataset.valor = h.valor;
        btn.addEventListener('click', () => seleccionarHoraCita(h.valor, btn));
        contenedor.appendChild(btn);
    });
}

function seleccionarHoraCita(valor, boton) {
    document.querySelectorAll('.btn-hora').forEach(el => el.classList.remove('seleccionada'));
    boton.classList.add('seleccionada');
    document.getElementById('cita-hora').value = valor;
}

document.addEventListener('DOMContentLoaded', () => {
    renderizarCalendario();
    renderizarHorariosDisponibles();
    const prevBtn = document.getElementById('prev-month');
    const nextBtn = document.getElementById('next-month');

    if (prevBtn) {
        prevBtn.addEventListener('click', () => {
            mesCal--; if (mesCal < 0) { mesCal = 11; añoCal--; } renderizarCalendario();
        });
    }
    if (nextBtn) {
        nextBtn.addEventListener('click', () => {
            mesCal++; if (mesCal > 11) { mesCal = 0; añoCal++; } renderizarCalendario();
        });
    }
});

// ==========================================
// LÓGICA SELECTORES DE FECHA DE NACIMIENTO
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const selectAnio = document.getElementById('pac-fecha-anio');
    const selectMes = document.getElementById('pac-fecha-mes');
    const selectDia = document.getElementById('pac-fecha-dia');
    const inputFechaOculta = document.getElementById('pac-fecha');

    if (!selectAnio || !selectMes || !selectDia) return;

    const anioActual = new Date().getFullYear();
    for (let i = anioActual; i >= anioActual - 100; i--) {
        const option = document.createElement('option');
        option.value = i;
        option.textContent = i;
        selectAnio.appendChild(option);
    }

    function actualizarDias() {
    const anio = parseInt(selectAnio.value);
    const mes = parseInt(selectMes.value);

    // Si falta año o mes, conserva los días del 1 al 31.
    if (!anio || !mes) return;

    const diaSeleccionado = selectDia.value;

    selectDia.innerHTML = '<option value="" disabled selected>Día</option>';

    const diasEnElMes = new Date(anio, mes, 0).getDate();

    for (let i = 1; i <= diasEnElMes; i++) {
        const option = document.createElement('option');
        const valorDia = i.toString().padStart(2, '0');

        option.value = valorDia;
        option.textContent = i;
        selectDia.appendChild(option);
    }

    if (diaSeleccionado && parseInt(diaSeleccionado) <= diasEnElMes) {
        selectDia.value = diaSeleccionado;
    }
}   

    function consolidarFecha() {
        if (selectAnio.value && selectMes.value && selectDia.value) {
            inputFechaOculta.value = `${selectAnio.value}-${selectMes.value}-${selectDia.value}`;
        } else {
            inputFechaOculta.value = "";
        }
    }

    selectAnio.addEventListener('change', () => { actualizarDias(); consolidarFecha(); });
    selectMes.addEventListener('change', () => { actualizarDias(); consolidarFecha(); });
    selectDia.addEventListener('change', consolidarFecha);
});

// ==========================================
// CARGAR SELECTS EN MODAL CITA (ADMIN)
// ==========================================

async function cargarSelectsModalCita() {

    const selectPacientes = document.getElementById('cita-paciente');
    const selectServicios = document.getElementById('cita-servicio');

    // PACIENTES
    if (selectPacientes) {

        selectPacientes.innerHTML =
            '<option value="">Cargando pacientes...</option>';

        try {

            const { data: pacientes, error } = await client
                .from('Pacientes')
                .select('id, nombre, apellido')
                .order('nombre', { ascending: true });

            if (error) {
                throw error;
            }

            if (!pacientes || pacientes.length === 0) {

                selectPacientes.innerHTML =
                    '<option value="">No hay pacientes registrados</option>';

                console.warn('No se encontraron pacientes.');

            } else {

                selectPacientes.innerHTML =
                    '<option value="" disabled selected>Selecciona paciente</option>' +

                    pacientes.map(p => `
                        <option value="${p.id}">
                            ${p.nombre} ${p.apellido}
                        </option>
                    `).join('');

                console.log('Pacientes cargados:', pacientes);

            }

        } catch (error) {

            console.error('Error al cargar pacientes:', error);

            selectPacientes.innerHTML =
                '<option value="">Error al cargar pacientes</option>';

        }
    }


    // SERVICIOS
    if (selectServicios) {

        selectServicios.innerHTML =
            '<option value="">Cargando servicios...</option>';

        try {

            const { data: servicios, error } = await client
                .from('Servicios')
                .select('id, nombre, costo')
                .order('nombre', { ascending: true });

            if (error) {
                throw error;
            }

            selectServicios.innerHTML =
                '<option value="" disabled selected>Selecciona servicio</option>' +

                (servicios || []).map(s => `
                    <option value="${s.id}" data-costo="${s.costo || 0}">
                        ${s.nombre}
                    </option>
                `).join('');

        } catch (error) {

            console.error('Error al cargar servicios:', error);

            selectServicios.innerHTML =
                '<option value="">Error al cargar servicios</option>';

        }
    }

}

function seleccionarFechaAgenda(fecha) {
    agendaFechaSeleccionada = new Date(fecha);
    agendaMesCal = fecha.getMonth();
    agendaAñoCal = fecha.getFullYear();

    // Ocultar calendario después de seleccionar
    if (calAgendaFlotante) calAgendaFlotante.style.display = 'none';

    renderizarCalendarioAgenda();

    // --- NUEVO: Conectar el calendario con la cinta de 7 días ---
    if (typeof actualizarAgenda === 'function') {
        let dir = fecha < fechaActual ? 'derecha' : 'izquierda';
        fechaActual = new Date(fecha); // Actualiza la fecha global en dashCitas.js
        actualizarAgenda(dir);
    }
}

/* =========================================================
   AGENDA ADMINISTRATIVA: CONSULTA Y FILTROS DE CITAS
========================================================= */

let citasAdminCache = [];
let pacientesAdminCache = [];
let serviciosAdminCache = [];
let fechaAgendaAdmin = new Date();

function fechaLocalAdmin(fecha) {
    const f = new Date(fecha);
    const anio = f.getFullYear();
    const mes = String(f.getMonth() + 1).padStart(2, "0");
    const dia = String(f.getDate()).padStart(2, "0");

    return `${anio}-${mes}-${dia}`;
}

function normalizarTextoAdmin(texto) {
    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function horaLocalAdmin(fecha) {
    if (!fecha) return "";

    const coincidencia = String(fecha).match(/T(\d{2}):(\d{2})/);

    if (!coincidencia) return "";

    return `${coincidencia[1]}:${coincidencia[2]}`;
}

function crearElementoAdmin(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);
    if (clase) elemento.className = clase;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
}

async function obtenerFotoPacienteAdmin(avatar) {
    if (!avatar) return null;

    // Si ya viene como URL, extraer la ruta del archivo
    let ruta = avatar;

    if (avatar.startsWith("http")) {
        try {
            const url = new URL(avatar);
            const marcador = "/avatares_pacientes/";

            const posicion = url.pathname.indexOf(marcador);

            if (posicion === -1) return avatar;

            ruta = decodeURIComponent(
                url.pathname.substring(posicion + marcador.length)
            );
        } catch (error) {
            console.error("Error al procesar avatar:", error);
            return null;
        }
    }

    // Obtener URL temporal del bucket privado
    const { data, error } = await client.storage
        .from("avatares_pacientes")
        .createSignedUrl(ruta, 3600);

    if (error) {
        console.error("Error al obtener foto del paciente:", error);
        return null;
    }

    return data.signedUrl;
}

async function inicializarAgendaAdmin() {
    const lista = document.getElementById("lista-citas-agenda");
    const filtroServicio = document.getElementById("filtro-servicio-citas");

    if (!lista || !filtroServicio || typeof client === "undefined") return;

    lista.textContent = "Cargando citas...";

    try {
        const [respuestaCitas, respuestaPacientes, respuestaServicios] =
            await Promise.all([
                client.from("Citas")
                    .select("id, fecha_hora, estado, paciente, servicio, odontologo")
                    .order("fecha_hora", { ascending: true }),

                client.from("Pacientes")
                    .select("id, nombre, apellido, avatar"),

                client.from("Servicios")
                    .select("id, nombre, costo")
                    .order("nombre", { ascending: true })
            ]);

        if (respuestaCitas.error) throw respuestaCitas.error;
        if (respuestaPacientes.error) throw respuestaPacientes.error;
        if (respuestaServicios.error) throw respuestaServicios.error;

        citasAdminCache = respuestaCitas.data || [];
        pacientesAdminCache = respuestaPacientes.data || [];
        serviciosAdminCache = respuestaServicios.data || [];

        // Obtener las fotografías de los pacientes
        pacientesAdminCache = await Promise.all(
            pacientesAdminCache.map(async paciente => ({
                ...paciente,
                avatarUrl: await obtenerFotoPacienteAdmin(paciente.avatar)
            }))
        );

        // Llenar el filtro de servicios
        filtroServicio.innerHTML = '<option value="">Todos los servicios</option>';

        serviciosAdminCache.forEach(servicio => {
            const opcion = document.createElement("option");
            opcion.value = servicio.id;
            opcion.textContent = servicio.nombre;
            filtroServicio.appendChild(opcion);
        });

        // Primera carga: mostrar las citas del día actual
        actualizarCitasVisiblesAdmin(fechaAgendaAdmin);
        actualizarConteoCitasPorDiaAdmin();

    } catch (error) {
        console.error("Error al cargar las citas del administrador:", error);

        lista.textContent = "No se pudieron cargar las citas. Revisa la consola.";
        document.getElementById("contador-citas-agenda").textContent =
            "Error al consultar";
    }
}

/* ==========================================================
   RESALTAR EN EL CALENDARIO LOS DÍAS CON COINCIDENCIAS
   La búsqueda recorre todas las fechas, no solo el día activo.
========================================================== */
function obtenerFechasCoincidentesAdmin(){
    const buscador=document.getElementById("buscar-paciente");
    const filtro=document.getElementById("filtro-servicio-citas");
    const q=normalizarTextoAdmin(buscador?.value||"");
    const servicioSeleccionado=filtro?.value||"";
    const fechas=new Set();

    if(!q&&!servicioSeleccionado)return fechas;

    citasAdminCache.forEach(cita=>{
        if(!cita.fecha_hora||String(cita.estado||"").toUpperCase()==="CANCELADA")return;
        if(servicioSeleccionado&&String(cita.servicio)!==String(servicioSeleccionado))return;

        const paciente=pacientesAdminCache.find(p=>String(p.id)===String(cita.paciente));
        const servicio=serviciosAdminCache.find(s=>String(s.id)===String(cita.servicio));
        const nombrePaciente=`${paciente?.nombre||""} ${paciente?.apellido||""}`;
        const nombreServicio=servicio?.nombre||"";

        if(!q||
            normalizarTextoAdmin(nombrePaciente).includes(q)||
            normalizarTextoAdmin(nombreServicio).includes(q)){
            fechas.add(fechaLocalAdmin(cita.fecha_hora));
        }
    });
    return fechas;
}

function actualizarResaltadoCalendarioAdmin(){
    const fechas=obtenerFechasCoincidentesAdmin();

    // Calendario mensual flotante: cada botón representa un día del mes visible.
    const contenedorMes=document.getElementById("agenda-dias-calendario");
    const etiquetaMes=document.getElementById("agenda-mes-anio");
    if(contenedorMes&&etiquetaMes){
        const partes=normalizarTextoAdmin(etiquetaMes.textContent).match(/([a-zñ]+)\s+(\d{4})/);
        const meses=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
        if(partes){
            const mes=meses.indexOf(partes[1]);
            const anio=Number(partes[2]);
            contenedorMes.querySelectorAll(".cal-day").forEach(btn=>{
                const dia=Number(btn.textContent.trim());
                if(mes<0||!dia)return;
                const iso=`${anio}-${String(mes+1).padStart(2,"0")}-${String(dia).padStart(2,"0")}`;
                btn.dataset.fecha=iso;
                btn.classList.toggle("coincide-busqueda",fechas.has(iso));
                btn.title=fechas.has(iso)?"Hay citas que coinciden con la búsqueda":"";
            });
        }
    }

    // Cinta de siete días: el día central corresponde a la fecha activa.
    const cinta=document.getElementById("contenedor-dias");
    if(cinta){
        const dias=[...cinta.querySelectorAll(".dia")];
        dias.forEach((dia,index)=>{
            const fecha=new Date(fechaAgendaAdmin);
            fecha.setDate(fecha.getDate()+index-3);
            const iso=fechaLocalAdmin(fecha);
            dia.dataset.fecha=iso;
            dia.classList.toggle("tiene-coincidencias",fechas.has(iso));
            dia.title=fechas.has(iso)?"Hay citas que coinciden con la búsqueda":"";
        });
    }
}

function actualizarConteoCitasPorDiaAdmin(){
    const cinta = document.getElementById("contenedor-dias");
    if (!cinta || !fechaAgendaAdmin) return;

    const dias = [...cinta.querySelectorAll(".dia")];
    dias.forEach((dia, index) => {
        // La cinta muestra tres días antes, el día seleccionado y tres después.
        const fecha = new Date(fechaAgendaAdmin);
        fecha.setHours(0, 0, 0, 0);
        fecha.setDate(fecha.getDate() + index - 3);
        const fechaISO = fechaLocalAdmin(fecha);

        const cantidad = citasAdminCache.filter(cita =>
            cita.fecha_hora &&
            fechaLocalAdmin(cita.fecha_hora) === fechaISO &&
            String(cita.estado || "").toUpperCase() !== "CANCELADA"
        ).length;

        let etiqueta = dia.querySelector(".cantidad-citas-dia");

        // No mostrar el contador en el día seleccionado ni en días sin citas.
        if (fechaISO === fechaLocalAdmin(fechaAgendaAdmin) || cantidad === 0) {
            if (etiqueta) etiqueta.remove();
        } else {
            if (!etiqueta) {
                etiqueta = document.createElement("span");
                etiqueta.className = "cantidad-citas-dia";
                dia.insertBefore(etiqueta, dia.firstChild);
            }

            const texto = `${cantidad} ${cantidad === 1 ? "cita" : "citas"}`;
            if (etiqueta.textContent !== texto) {
                etiqueta.textContent = texto;
            }
        }

        dia.dataset.fecha = fechaISO;
    });
}

function instalarObservadoresResaltadoAgendaAdmin(){
    const ids=["agenda-dias-calendario","contenedor-dias"];
    ids.forEach(id=>{
        const nodo=document.getElementById(id);
        if(!nodo||nodo.dataset.resaltadoObserver==="true")return;
        const observer=new MutationObserver(()=>{
            actualizarResaltadoCalendarioAdmin();
            actualizarConteoCitasPorDiaAdmin();
        });
        observer.observe(nodo,{childList:true,subtree:true});
        nodo.dataset.resaltadoObserver="true";
    });
}

function actualizarCitasVisiblesAdmin(fecha) {
    const lista = document.getElementById("lista-citas-agenda");
    const contador = document.getElementById("contador-citas-agenda");
    const titulo = document.getElementById("titulo-citas-dia");
    const filtroServicio = document.getElementById("filtro-servicio-citas");
    const buscador = document.getElementById("buscar-paciente");

    if (!lista) return;

    const fechaNuevaISO = fechaLocalAdmin(fecha);
    const fechaAnteriorISO = fechaLocalAdmin(fechaAgendaAdmin);

    // Al cambiar de día se limpian automáticamente los filtros de paciente/servicio.
    if (fechaNuevaISO !== fechaAnteriorISO) {
        if (buscador) buscador.value = "";
        if (filtroServicio) filtroServicio.value = "";
        const limpiar = document.getElementById("limpiar-busqueda");
        if (limpiar) limpiar.hidden = true;
    }

    fechaAgendaAdmin = new Date(fecha);

    const fechaBuscada = fechaLocalAdmin(fechaAgendaAdmin);
    const servicioSeleccionado = filtroServicio?.value || "";
    const busqueda = normalizarTextoAdmin(buscador?.value || "");
    const citasDelDia = citasAdminCache.filter(cita =>
        cita.fecha_hora &&
        fechaLocalAdmin(cita.fecha_hora) === fechaBuscada &&
        String(cita.estado || "").toUpperCase() !== "CANCELADA"
    );
    const totalDia = citasDelDia.length;

    const citasFiltradas = citasDelDia
        .filter(cita => {

            // Filtrar por servicio
            if (
                servicioSeleccionado &&
                String(cita.servicio) !== String(servicioSeleccionado)
            ) {
                return false;
            }

            const paciente = pacientesAdminCache.find(
                p => String(p.id) === String(cita.paciente)
            );

            const servicio = serviciosAdminCache.find(
                s => String(s.id) === String(cita.servicio)
            );

            const nombrePaciente = paciente
                ? `${paciente.nombre || ""} ${paciente.apellido || ""}`
                : "Paciente no encontrado";

            const nombreServicio = servicio
                ? servicio.nombre
                : "Servicio no encontrado";

            // Buscar por paciente o por servicio
            if (busqueda) {
                const coincide =
                    normalizarTextoAdmin(nombrePaciente).includes(busqueda) ||
                    normalizarTextoAdmin(nombreServicio).includes(busqueda);

                if (!coincide) return false;
            }

            return true;
        })
        .sort((a, b) =>
            new Date(a.fecha_hora) - new Date(b.fecha_hora)
        );

    // Actualizar título y contador
    if (titulo) {
        titulo.textContent = "Citas del día";
    }

    if (contador) {
        contador.textContent =
            `Total del día: ${totalDia} ${totalDia === 1 ? "cita" : "citas"} (sin canceladas) · Mostrando: ${citasFiltradas.length}`;
        contador.setAttribute("title",
            `${totalDia} citas registradas para este día, incluyendo pendientes, confirmadas y terminadas. Las canceladas no se cuentan.`);
    }

    lista.innerHTML = "";
    actualizarResaltadoCalendarioAdmin();
    actualizarConteoCitasPorDiaAdmin();

    if (citasFiltradas.length === 0) {
        const mensaje = crearElementoAdmin(
            "p",
            "",
            "No hay citas que coincidan con los filtros seleccionados."
        );

        mensaje.style.textAlign = "center";
        mensaje.style.padding = "25px 15px";
        mensaje.style.color = "#777";

        lista.appendChild(mensaje);
        return;
    }

    citasFiltradas.forEach(cita => {
        const paciente = pacientesAdminCache.find(
            p => String(p.id) === String(cita.paciente)
        );

        const servicio = serviciosAdminCache.find(
            s => String(s.id) === String(cita.servicio)
        );

        const nombrePaciente = paciente
            ? `${paciente.nombre || ""} ${paciente.apellido || ""}`.trim()
            : "Paciente no encontrado";

        const nombreServicio = servicio
            ? servicio.nombre
            : "Servicio no encontrado";

        const horaInicio = horaLocalAdmin(cita.fecha_hora);

        // Calcular los 30 minutos de duración sin cambiar la zona horaria.
        const partesHora = String(cita.fecha_hora).match(/T(\d{2}):(\d{2})/);

        let horaFin = "";

        if (partesHora) {
            let minutos = parseInt(partesHora[1]) * 60 +
                parseInt(partesHora[2]) + 30;

            minutos %= 24 * 60;

            const horasFin = String(Math.floor(minutos / 60)).padStart(2, "0");
            const minutosFin = String(minutos % 60).padStart(2, "0");

            horaFin = `${horasFin}:${minutosFin}`;
        }

        const iniciales = nombrePaciente
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(palabra => palabra.charAt(0).toUpperCase())
            .join("");

        const estado = String(cita.estado || "PENDIENTE").toUpperCase();

        const clasesEstado = {
            "PENDIENTE": "pendiente",
            "CONFIRMADA": "confirmada",
            "CANCELADA": "cancelada",
            "TERMINADA": "terminada"
        };

        const claseEstado = clasesEstado[estado] || "pendiente";

        // Contenedor de la cita
        const tarjeta = crearElementoAdmin("div", "citas-pacientes");

        const bloqueHoraPaciente = crearElementoAdmin("div", "hora-paciente");

        const bloqueHora = crearElementoAdmin("div", "hora");
        bloqueHora.appendChild(
            crearElementoAdmin("p", "titulo", horaInicio)
        );
        bloqueHora.appendChild(
            crearElementoAdmin("p", "", horaFin)
        );

        const separador = crearElementoAdmin("hr", "separador-vertical");

        const bloquePaciente = crearElementoAdmin("div", "paciente");

        const foto = crearElementoAdmin("div", "foto-paciente");

        if (paciente && paciente.avatarUrl) {
            const imagen = document.createElement("img");
            imagen.src = paciente.avatarUrl;
            imagen.alt = `Foto de ${nombrePaciente}`;
            imagen.className = "imagen-paciente-agenda";

            imagen.onerror = () => {
                imagen.remove();
                foto.innerHTML = "";
                foto.appendChild(
                    crearElementoAdmin("p", "", iniciales || "P")
                );
            };

            foto.appendChild(imagen);
        } else {
            foto.appendChild(
                crearElementoAdmin("p", "", iniciales || "P")
            );
        }

        const datos = crearElementoAdmin("div", "nombre-servicio");
        datos.appendChild(
            crearElementoAdmin("p", "titulo", nombrePaciente)
        );
        datos.appendChild(
            crearElementoAdmin("p", "", nombreServicio)
        );

        bloquePaciente.append(foto, datos);
        bloqueHoraPaciente.append(bloqueHora, separador, bloquePaciente);

        const bloqueEstado = crearElementoAdmin("div", "estado-info");
        const botonEstado = crearElementoAdmin(
            "button",
            `btn estado ${claseEstado}`,
            estado
        );
        botonEstado.type = "button";
        botonEstado.disabled = true;

        bloqueEstado.appendChild(botonEstado);

        // Menú de tres puntitos
        const menuAcciones = document.createElement("div");
        menuAcciones.className = "menu-acciones-cita-admin";

        const btnMenu = document.createElement("button");
        btnMenu.type = "button";
        btnMenu.className = "btn-menu-cita-admin";
        btnMenu.innerHTML = '<i class="bi bi-three-dots-vertical"></i>';
        btnMenu.setAttribute("aria-label", "Opciones de la cita");

        const opcionesMenu = document.createElement("div");
        opcionesMenu.className = "opciones-menu-cita-admin menu-flotante-admin";

        const btnConfirmar = document.createElement("button");
        btnConfirmar.type = "button";
        btnConfirmar.innerHTML = '<i class="bi bi-check2"></i> Confirmar cita';

        const btnModificar = document.createElement("button");
        btnModificar.type = "button";
        btnModificar.innerHTML = '<i class="bi bi-pencil-square"></i> Modificar cita';

        const btnCancelar = document.createElement("button");
        btnCancelar.type = "button";
        btnCancelar.className = "opcion-peligro";
        btnCancelar.innerHTML = '<i class="bi bi-x-circle"></i> Cancelar cita';

        const btnComprobante = document.createElement("button");
        btnComprobante.type = "button";
        btnComprobante.innerHTML = '<i class="bi bi-file-earmark-pdf"></i> Comprobante';

        btnMenu.addEventListener("click", (e) => {
            e.stopPropagation();

            const estabaAbierto = opcionesMenu.classList.contains("abierto");

            // Cerrar cualquier otro menú
            document.querySelectorAll(".opciones-menu-cita-admin.abierto")
                .forEach(menu => menu.classList.remove("abierto"));

            if (estabaAbierto) {
                opcionesMenu.classList.remove("abierto");
                return;
            }

            // Colocar el menú directamente en el body
            if (!opcionesMenu.isConnected) {
                document.body.appendChild(opcionesMenu);
            }

            opcionesMenu.style.visibility = "hidden";
            opcionesMenu.classList.add("abierto");

            const rect = btnMenu.getBoundingClientRect();
            const altoMenu = opcionesMenu.offsetHeight;
            const anchoMenu = opcionesMenu.offsetWidth;

            const espacioAbajo = window.innerHeight - rect.bottom;
            const espacioArriba = rect.top;

            // Abrir hacia arriba o hacia abajo según el espacio disponible
            let top;

            if (espacioAbajo >= altoMenu + 10 || espacioAbajo >= espacioArriba) {
                top = Math.min(rect.bottom + 6, window.innerHeight - altoMenu - 10);
            } else {
                top = Math.max(10, rect.top - altoMenu - 6);
            }

            // Evitar que salga por los lados de la pantalla
            let left = rect.right - anchoMenu;
            left = Math.max(10, Math.min(left, window.innerWidth - anchoMenu - 10));

            opcionesMenu.style.position = "fixed";
            opcionesMenu.style.top = `${top}px`;
            opcionesMenu.style.left = `${left}px`;
            opcionesMenu.style.right = "auto";
            opcionesMenu.style.zIndex = "100000";

            opcionesMenu.style.visibility = "visible";
        });

        btnModificar.addEventListener("click", () => {
            opcionesMenu.classList.remove("abierto");
            abrirModalModificarAdmin(cita.id);
        });

        btnCancelar.addEventListener("click", () => {
            opcionesMenu.classList.remove("abierto");
            abrirModalCancelarAdmin(cita.id);
        });

        btnComprobante.addEventListener("click", () => {
            opcionesMenu.classList.remove("abierto");

            const fechaPartes = String(cita.fecha_hora).split("T")[0].split("-");
            const fechaPDF = `${fechaPartes[2]}/${fechaPartes[1]}/${fechaPartes[0]}`;
            const horaPDF = horaLocalAdmin(cita.fecha_hora);
            const costoPDF = servicio?.costo || "0.00";

            descargarComprobante(
                cita.id,
                nombrePaciente,
                nombreServicio,
                fechaPDF,
                horaPDF,
                costoPDF
            );
        });

        btnConfirmar.addEventListener("click", () => {
            opcionesMenu.classList.remove("abierto");
            abrirModalConfirmarAdmin(cita.id);
        });


        if (String(cita.estado).toUpperCase() === "TERMINADA" || String(cita.estado).toUpperCase() === "CANCELADA") {
            opcionesMenu.append(btnComprobante);
        }else if (String(cita.estado).toUpperCase() === "CONFIRMADA") {
            opcionesMenu.append(btnModificar, btnCancelar, btnComprobante);
        } else {
            opcionesMenu.append(btnConfirmar, btnModificar, btnCancelar, btnComprobante);
        }
        menuAcciones.appendChild(btnMenu);
        bloqueEstado.appendChild(menuAcciones);

        tarjeta.append(bloqueHoraPaciente, bloqueEstado);
        lista.appendChild(tarjeta);
    });
}

// Conectar los filtros y cargar las citas al abrir la página
document.addEventListener("DOMContentLoaded", () => {
    const filtroServicio = document.getElementById("filtro-servicio-citas");
    const buscador = document.getElementById("buscar-paciente");
    const limpiarBusqueda = document.getElementById("limpiar-busqueda");

    filtroServicio?.addEventListener("change", () => {
        actualizarCitasVisiblesAdmin(fechaAgendaAdmin);
        actualizarResaltadoCalendarioAdmin();
    });

    buscador?.addEventListener("input", () => {
        actualizarCitasVisiblesAdmin(fechaAgendaAdmin);
        actualizarResaltadoCalendarioAdmin();

        if (limpiarBusqueda) {
            limpiarBusqueda.hidden = !buscador.value;
        }
    });

    limpiarBusqueda?.addEventListener("click", () => {
        if (buscador) {
            buscador.value = "";
            buscador.focus();
        }

        limpiarBusqueda.hidden = true;
        actualizarCitasVisiblesAdmin(fechaAgendaAdmin);
        actualizarResaltadoCalendarioAdmin();
    });

    instalarObservadoresResaltadoAgendaAdmin();
    inicializarAgendaAdmin();
});

// Esta función será llamada desde dashCitas.js al cambiar de día
window.actualizarCitasVisibles = actualizarCitasVisiblesAdmin;

// ==========================================
// ACCIONES DE CITAS DEL ADMINISTRADOR
// ==========================================

let idCitaCancelarAdmin = null;
let idCitaConfirmarAdmin = null;

function abrirModalConfirmarAdmin(id) {
    idCitaConfirmarAdmin = id;

    document.getElementById("modalConfirmarCitaAdmin").style.display = "flex";
}

function cerrarModalConfirmarAdmin() {
    document.getElementById("modalConfirmarCitaAdmin").style.display = "none";

    idCitaConfirmarAdmin = null;

    const btn = document.getElementById("btnAceptarConfirmacionAdmin");
    btn.disabled = false;
    btn.textContent = "Confirmar cita";
}

let calendarioModificarAdmin = {
    mes: new Date().getMonth(),
    anio: new Date().getFullYear()
};

const horariosModificarAdmin = [
    { texto: "16:30", valor: "16:30:00" },
    { texto: "17:00", valor: "17:00:00" },
    { texto: "17:30", valor: "17:30:00" },
    { texto: "18:00", valor: "18:00:00" },
    { texto: "18:30", valor: "18:30:00" },
    { texto: "19:00", valor: "19:00:00" },
    { texto: "19:30", valor: "19:30:00" }
];

function cerrarModalModificarAdmin() {
    document.getElementById("modalModificarCitaAdmin").style.display = "none";
    document.getElementById("formModificarCitaAdmin").reset();
    document.getElementById("calendario-flotante-mod-admin").style.display = "none";
    document.getElementById("feedback-modificar-admin").textContent = "";
}

function abrirModalModificarAdmin(idCita) {
    const cita = citasAdminCache.find(c => String(c.id) === String(idCita));

    if (!cita) {
        alert("No se encontró la cita.");
        return;
    }

    const paciente = pacientesAdminCache.find(
        p => String(p.id) === String(cita.paciente)
    );

    const servicio = serviciosAdminCache.find(
        s => String(s.id) === String(cita.servicio)
    );

    const nombrePaciente = paciente
        ? `${paciente.nombre || ""} ${paciente.apellido || ""}`.trim()
        : "Paciente no encontrado";

    // Llenar servicios
    const selectServicio = document.getElementById("mod-cita-servicio-admin");

    selectServicio.innerHTML =
        '<option value="" disabled>Selecciona servicio</option>' +
        serviciosAdminCache.map(s =>
            `<option value="${s.id}">${s.nombre} ($${s.costo || 0} MXN)</option>`
        ).join("");

    document.getElementById("mod-cita-id-admin").value = cita.id;
    document.getElementById("mod-cita-paciente-admin").value = nombrePaciente;
    document.getElementById("mod-cita-servicio-admin").value = cita.servicio;
    document.getElementById("mod-cita-odontologo-admin").value = cita.odontologo || 1;

    // Recuperar fecha y hora sin alterar la zona horaria
    const fechaHora = String(cita.fecha_hora);
    const fecha = fechaHora.split("T")[0];
    const hora = (fechaHora.split("T")[1] || "16:30:00").substring(0, 8);

    const [anio, mes, dia] = fecha.split("-").map(Number);

    document.getElementById("mod-cita-fecha-admin").value = fecha;
    document.getElementById("mod-cita-hora-admin").value = hora;

    document.getElementById("texto-fecha-seleccionada-mod-admin").textContent =
        `${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${anio}`;

    calendarioModificarAdmin.mes = mes - 1;
    calendarioModificarAdmin.anio = anio;

    const costo = servicio?.costo || 0;
    document.getElementById("costo-mod-cita-admin").textContent =
        `$${Number(costo).toFixed(2)} MXN`;

    document.getElementById("modalModificarCitaAdmin").style.display = "flex";

    renderizarCalendarioModificarAdmin();
    renderizarHorariosModificarAdmin();
    verificarHorariosModificarAdmin(fecha, cita.id, hora);
}

function cerrarCalendarioModificarAdmin() {
    document.getElementById("calendario-flotante-mod-admin").style.display = "none";
}

function renderizarCalendarioModificarAdmin() {
    const grid = document.getElementById("dias-calendario-mod-admin");
    const titulo = document.getElementById("mes-año-display-mod-admin");
    const btnAnterior = document.getElementById("prev-month-mod-admin");

    if (!grid || !titulo) return;

    const nombres = [
        "Enero", "Febrero", "Marzo", "Abril",
        "Mayo", "Junio", "Julio", "Agosto",
        "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    const mes = calendarioModificarAdmin.mes;
    const anio = calendarioModificarAdmin.anio;

    titulo.textContent = `${nombres[mes]} ${anio}`;
    grid.innerHTML = "";

    const primerDia = new Date(anio, mes, 1).getDay();
    const offsetLunes = primerDia === 0 ? 6 : primerDia - 1;
    const diasMes = new Date(anio, mes + 1, 0).getDate();

    for (let dia = 1; dia <= diasMes; dia++) {
        const fecha = new Date(anio, mes, dia);
        const diaSemana = fecha.getDay();

        const celda = document.createElement("div");
        celda.className = "cal-day";
        celda.textContent = dia;

        celda.style.gridRowStart = Math.floor((dia - 1 + offsetLunes) / 7) + 1;
        celda.style.gridColumnStart = offsetLunes === 0
            ? (diaSemana === 0 ? 7 : diaSemana)
            : ((dia - 1 + offsetLunes) % 7) + 1;

        const fechaTexto = [
            anio,
            String(mes + 1).padStart(2, "0"),
            String(dia).padStart(2, "0")
        ].join("-");

        if (fechaTexto === document.getElementById("mod-cita-fecha-admin").value) {
            celda.classList.add("seleccionado");
        }

        const esPasado = fecha < hoy;
        const esFinSemana = diaSemana === 0 || diaSemana === 6;

        // Comprobar si ya pasó el último horario disponible
        const sinHorarios = diaSinHorarios(fechaTexto, "19:30:00");

        if (esPasado || esFinSemana || sinHorarios) {
            celda.classList.add("disabled");
        } else {
            celda.addEventListener("click", () => {
                seleccionarFechaModificarAdmin(fechaTexto, celda);
            });
        }

        grid.appendChild(celda);
    }

    if (btnAnterior) {
        btnAnterior.disabled =
            anio === hoy.getFullYear() && mes === hoy.getMonth();
    }
}

function seleccionarFechaModificarAdmin(fecha, elemento) {
    document.querySelectorAll("#dias-calendario-mod-admin .cal-day")
        .forEach(dia => dia.classList.remove("seleccionado"));

    elemento.classList.add("seleccionado");

    document.getElementById("mod-cita-fecha-admin").value = fecha;

    const [anio, mes, dia] = fecha.split("-");

    document.getElementById("texto-fecha-seleccionada-mod-admin").textContent =
        `${dia}/${mes}/${anio}`;

    cerrarCalendarioModificarAdmin();

    document.getElementById("mod-cita-hora-admin").value = "";

    renderizarHorariosModificarAdmin();
    verificarHorariosModificarAdmin(
        fecha,
        document.getElementById("mod-cita-id-admin").value
    );
}

function renderizarHorariosModificarAdmin() {
    const contenedor = document.getElementById("horarios-contenedor-mod-admin");
    if (!contenedor) return;

    contenedor.innerHTML = "";

    horariosModificarAdmin.forEach(horario => {
        const boton = document.createElement("button");

        boton.type = "button";
        boton.className = "btn-hora";
        boton.textContent = horario.texto;
        boton.dataset.valor = horario.valor;

        boton.addEventListener("click", () => {
            if (boton.disabled) return;

            contenedor.querySelectorAll(".btn-hora")
                .forEach(b => b.classList.remove("seleccionada"));

            boton.classList.add("seleccionada");

            document.getElementById("mod-cita-hora-admin").value =
                horario.valor;
        });

        contenedor.appendChild(boton);
    });
}

function verificarHorariosModificarAdmin(fecha, idCitaActual, horaOriginal = null) {
    const odontologoSeleccionado =
        document.getElementById("mod-cita-odontologo-admin").value || "1";

    const citasOcupadas = citasAdminCache.filter(cita => {
        if (String(cita.id) === String(idCitaActual)) return false;

        const estado = String(cita.estado || "").toUpperCase();

        if (!["PENDIENTE", "CONFIRMADA"].includes(estado)) return false;

        if (!String(cita.fecha_hora).startsWith(fecha)) return false;

        return String(cita.odontologo || 1) === String(odontologoSeleccionado);
    });

    const horasOcupadas = citasOcupadas.map(cita =>
        horaLocalAdmin(cita.fecha_hora) + ":00"
    );

    const horaActual = horaOriginal ||
        document.getElementById("mod-cita-hora-admin").value;

    document.querySelectorAll("#horarios-contenedor-mod-admin .btn-hora")
        .forEach(boton => {
            const ocupada = horasOcupadas.includes(boton.dataset.valor) &&
                boton.dataset.valor !== horaActual;

            const yaPaso = horaYaPaso(fecha, boton.dataset.valor);

            // Deshabilitar si está ocupada o si ya pasó la hora
            const noDisponible = ocupada || yaPaso;

            boton.disabled = noDisponible;
            boton.classList.toggle("ocupada", noDisponible);

            if (noDisponible) {
                boton.style.backgroundColor = "#e2e8f0";
                boton.style.color = "#94a3b8";
                boton.style.cursor = "not-allowed";
            } else {
                boton.style.backgroundColor = "";
                boton.style.color = "";
                boton.style.cursor = "pointer";
            }

            if (boton.dataset.valor === horaActual && !noDisponible) {
                boton.classList.add("seleccionada");
            }
        });

    if (horaActual) {
        document.getElementById("mod-cita-hora-admin").value = horaActual;
    }
}

// Abrir y cerrar calendario de modificación
document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("btn-mostrar-calendario-mod-admin")
        ?.addEventListener("click", () => {
            const calendario =
                document.getElementById("calendario-flotante-mod-admin");

            calendario.style.display =
                calendario.style.display === "none" ? "block" : "none";
        });

    document.getElementById("prev-month-mod-admin")
        ?.addEventListener("click", () => {
            calendarioModificarAdmin.mes--;

            if (calendarioModificarAdmin.mes < 0) {
                calendarioModificarAdmin.mes = 11;
                calendarioModificarAdmin.anio--;
            }

            renderizarCalendarioModificarAdmin();
        });

    document.getElementById("next-month-mod-admin")
        ?.addEventListener("click", () => {
            calendarioModificarAdmin.mes++;

            if (calendarioModificarAdmin.mes > 11) {
                calendarioModificarAdmin.mes = 0;
                calendarioModificarAdmin.anio++;
            }

            renderizarCalendarioModificarAdmin();
        });

    document.getElementById("mod-cita-servicio-admin")
        ?.addEventListener("change", function () {
            const servicio = serviciosAdminCache.find(
                s => String(s.id) === String(this.value)
            );

            document.getElementById("costo-mod-cita-admin").textContent =
                `$${Number(servicio?.costo || 0).toFixed(2)} MXN`;
        });

    document.getElementById("formModificarCitaAdmin")
        ?.addEventListener("submit", async e => {
            e.preventDefault();

            const btn = document.getElementById("btnGuardarModificacionAdmin");
            const feedback = document.getElementById("feedback-modificar-admin");

            const id = document.getElementById("mod-cita-id-admin").value;
            const servicio = document.getElementById("mod-cita-servicio-admin").value;
            const odontologo = document.getElementById("mod-cita-odontologo-admin").value;
            const fecha = document.getElementById("mod-cita-fecha-admin").value;
            const hora = document.getElementById("mod-cita-hora-admin").value;

            if (!servicio || !fecha || !hora) {
                feedback.style.color = "#e74c3c";
                feedback.textContent = "Completa todos los campos y selecciona un horario.";
                return;
            }

            if (horaYaPaso(fecha, hora)) {
                feedback.style.color = "#e74c3c";
                feedback.textContent = "Ese horario ya pasó. Selecciona otro horario.";
                return;
            }

            try {
                btn.disabled = true;
                feedback.style.color = "#3498db";
                feedback.textContent = "Verificando disponibilidad...";
                const {data:ocupadas,error:consultaError}=await client.rpc("obtener_horarios_ocupados",{p_fecha:fecha});
                if(consultaError)throw consultaError;
                const original=(citasAdminCache||[]).find(c=>String(c.id)===String(id));
                const mismoHorarioOriginal=original&&String(original.fecha_hora||"").slice(0,10)===fecha&&
                    String(original.fecha_hora).split("T")[1]?.slice(0,8)===hora;
                const colision=(ocupadas||[]).some(c=>String(c.odontologo)===String(odontologo)&&
                    String(c.fecha_hora||"").split("T")[1]?.slice(0,8)===hora);
                if(colision&&!mismoHorarioOriginal){
                    feedback.style.color="#dc2626";
                    feedback.textContent="Ese horario acaba de ser ocupado. Selecciona otro.";
                    await renderizarHorariosModificarAdminAsync(fecha,null);
                    return;
                }
                feedback.textContent = "Guardando cambios...";

                const { error } = await client.from("Citas")
                    .update({
                        servicio: Number(servicio),
                        odontologo: Number(odontologo),
                        fecha_hora: `${fecha}T${hora}`
                    })
                    .eq("id", id);

                if (error) throw error;

                feedback.style.color = "#2ecc71";
                feedback.textContent = "¡Cita modificada correctamente!";

                setTimeout(() => window.location.reload(), 900);

            } catch (error) {
                console.error("Error al modificar cita:", error);

                feedback.style.color = "#e74c3c";
                feedback.textContent = error.code === "23505" && error.message.includes("idx_cita_unica_1_dia")
                    ? "No se pudo modificar: un paciente no puede tener dos citas en un día."
                    : "No se pudo modificar: " + error.message;

                btn.disabled = false;
            }
        });

    // Modal cancelar
    document.getElementById("btnConfirmarCancelacionAdmin")
        ?.addEventListener("click", async () => {
            if (!idCitaCancelarAdmin) return;

            const btn = document.getElementById("btnConfirmarCancelacionAdmin");

            try {
                btn.disabled = true;
                btn.textContent = "Cancelando...";

                const { error } = await client.from("Citas")
                    .update({ estado: "CANCELADA" })
                    .eq("id", idCitaCancelarAdmin);

                if (error) throw error;

                window.location.reload();

            } catch (error) {
                console.error("Error al cancelar cita:", error);
                alert("No se pudo cancelar la cita: " + error.message);

                btn.disabled = false;
                btn.textContent = "Cancelar cita";
            }
        });

    // Modal confirmar cita
document.getElementById("btnAceptarConfirmacionAdmin")
    ?.addEventListener("click", async () => {

        if (!idCitaConfirmarAdmin) return;

        const btn = document.getElementById("btnAceptarConfirmacionAdmin");

        try {
            btn.disabled = true;
            btn.textContent = "Confirmando...";

            const { data, error } = await client
                .from("Citas")
                .update({ estado: "CONFIRMADA" })
                .eq("id", idCitaConfirmarAdmin)
                .select("id, estado")
                .maybeSingle();

            if (error) throw error;

            if (!data) {
                throw new Error("No se pudo actualizar la cita.");
            }

            cerrarModalConfirmarAdmin();

            // Actualizar la agenda con el estado nuevo
            window.location.reload();

        } catch (error) {
            console.error("Error al confirmar cita:", error);

            alert("No se pudo confirmar la cita: " + error.message);

            btn.disabled = false;
            btn.textContent = "Confirmar cita";
        }
    });
});

function abrirModalCancelarAdmin(id) {
    idCitaCancelarAdmin = id;
    document.getElementById("modalCancelarCitaAdmin").style.display = "flex";
}

function cerrarModalCancelarAdmin() {
    document.getElementById("modalCancelarCitaAdmin").style.display = "none";
    idCitaCancelarAdmin = null;

    const btn = document.getElementById("btnConfirmarCancelacionAdmin");
    btn.disabled = false;
    btn.textContent = "Cancelar cita";
}


// El diseño y la impresión se gestionan desde comprobante.js.
function descargarComprobante(id, paciente, servicio, fecha, hora, costo) {
    if (typeof window.generarComprobanteCita !== "function") {
        alert("No se cargó comprobante.js. Revisa su inclusión en el HTML.");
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

function cerrarMenusCitasAdmin() {
    document.querySelectorAll(".opciones-menu-cita-admin.abierto")
        .forEach(menu => {
            menu.classList.remove("abierto");
        });
}

document.addEventListener("click", cerrarMenusCitasAdmin);

window.addEventListener("scroll", cerrarMenusCitasAdmin, true);

window.addEventListener("resize", cerrarMenusCitasAdmin);




async function cargarOdontologosModalesAdmin(){
    const selects=[document.getElementById("cita-odontologo"),document.getElementById("mod-cita-odontologo-admin")].filter(Boolean);
    if(!selects.length)return;
    const selected=selects.map(s=>s.value);
    selects.forEach(s=>{s.disabled=true;s.innerHTML='<option value="">Cargando odontólogos...</option>';});
    try{
        const {data,error}=await client.from("Odontologos").select(`id, Usuarios!Odontologos_Usuario_fkey(nombre, apellido)`).order("id");
        if(error)throw error;
        const rows=(data||[]).filter(o=>o.Usuarios);
        selects.forEach((s,i)=>{
            s.innerHTML='<option value="" disabled selected>Selecciona odontólogo</option>';
            rows.forEach(o=>{const op=document.createElement("option");op.value=o.id;op.textContent=`${o.Usuarios.nombre} ${o.Usuarios.apellido}`;s.appendChild(op);});
            if(selected[i]&&rows.some(o=>String(o.id)===String(selected[i])))s.value=selected[i];
            else if(i===0){
                const preferida=rows.find(o=>normalizarDiaAdmin(`${o.Usuarios.nombre} ${o.Usuarios.apellido}`)===normalizarDiaAdmin("Virginia Hernandez Sanchez"));
                if(preferida)s.value=String(preferida.id);
            }
            s.disabled=false;
        });
    }catch(e){console.error("Error cargando odontólogos:",e);selects.forEach(s=>{s.innerHTML='<option value="">No se pudieron cargar los odontólogos</option>';s.disabled=false;});}
}

/* ==========================================================
   AUTOCOMPLETADO DE PACIENTES EN EL MODAL DE NUEVA CITA
   Permite escribir para filtrar o elegir directamente de la lista.
========================================================== */
function configurarBusquedaPacienteCitaAdmin(){
    const select=document.getElementById("cita-paciente");
    if(!select||select.dataset.autocompleteReady==="true")return;

    const wrapper=document.createElement("div");
    wrapper.className="paciente-autocomplete-admin";
    select.parentElement.insertBefore(wrapper,select);
    wrapper.appendChild(select);

    const input=document.createElement("input");
    input.type="search";
    input.className="busqueda-paciente-cita-admin";
    input.placeholder="Buscar paciente por nombre o apellido...";
    input.autocomplete="off";
    input.setAttribute("aria-label","Buscar paciente");
    input.required=true;
    wrapper.insertBefore(input,select);

    const lista=document.createElement("div");
    lista.className="sugerencias-paciente-cita-admin";
    lista.hidden=true;
    wrapper.appendChild(lista);

    select.required=false;
    select.tabIndex=-1;
    select.setAttribute("aria-hidden","true");
    select.classList.add("select-paciente-oculto-admin");

    const normalizar=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
    const cerrar=()=>{lista.hidden=true;};
    const opciones=()=>Array.from(select.options).filter(o=>o.value);
    const elegir=o=>{
        if(!o)return;
        select.value=o.value;
        input.value=o.textContent.trim();
        input.setCustomValidity("");
        cerrar();
        select.dispatchEvent(new Event("change",{bubbles:true}));
    };
    const render=()=>{
        const q=normalizar(input.value);
        const filtradas=opciones().filter(o=>!q||normalizar(o.textContent).includes(q));
        lista.innerHTML="";
        if(!filtradas.length){
            const vacio=document.createElement("div");
            vacio.className="sin-resultados-paciente-cita-admin";
            vacio.textContent="No se encontraron pacientes";
            lista.appendChild(vacio);
        }else{
            filtradas.forEach(o=>{
                const item=document.createElement("button");
                item.type="button";
                item.className="sugerencia-paciente-cita-admin";
                item.textContent=o.textContent.trim();
                item.addEventListener("mousedown",e=>e.preventDefault());
                item.addEventListener("click",()=>elegir(o));
                lista.appendChild(item);
            });
        }
        lista.hidden=false;
    };

    input.addEventListener("focus",render);
    input.addEventListener("click",render);
    input.addEventListener("input",()=>{
        select.value="";
        input.setCustomValidity("Selecciona un paciente de la lista.");
        render();
    });
    input.addEventListener("keydown",e=>{
        if(e.key==="Escape")cerrar();
        if(e.key==="Enter"&&!lista.hidden){
            const primera=lista.querySelector(".sugerencia-paciente-cita-admin");
            if(primera){e.preventDefault();primera.click();}
        }
    });
    document.addEventListener("pointerdown",e=>{if(!wrapper.contains(e.target))cerrar();},true);
    select.dataset.autocompleteReady="true";
    input.value="";
}

/* ==========================================================
   HORARIOS DINÁMICOS POR ODONTÓLOGO (NUEVA Y MODIFICAR)
   Replica el comportamiento de cliCitas: tabla Horarios + RPC.
   ========================================================== */
let horariosNuevaCitaAdmin = [];
let solicitudNuevaAdmin = 0;
let solicitudModAdmin = 0;

function normalizarDiaAdmin(valor){
    return String(valor||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}
function minutosHorarioAdmin(valor){
    const p=String(valor||"").slice(0,8).split(":").map(Number);
    return (p[0]||0)*60+(p[1]||0);
}
function horaFormatoAdmin(min){
    return `${String(Math.floor(min/60)).padStart(2,"0")}:${String(min%60).padStart(2,"0")}:00`;
}
function fechaISOAdmin(d){
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
async function obtenerConfiguracionHorariosAdmin(odontologoId){
    if(!odontologoId)return [];
    const {data,error}=await client.from("Horarios")
        .select("dia_semana, hora_inicio, hora_fin")
        .eq("odontologo",Number(odontologoId));
    if(error)throw error;
    return data||[];
}
function crearBotonesHorarioAdmin(contenedor, configuracion, fecha, inputHora, onSelect){
    if(!contenedor)return;
    contenedor.innerHTML="";
    if(!fecha){contenedor.innerHTML="<p>Selecciona una fecha para consultar horarios.</p>";return;}
    const fechaObj=new Date(`${fecha}T12:00:00`);
    const dias=["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
    const horario=configuracion.find(h=>normalizarDiaAdmin(h.dia_semana)===normalizarDiaAdmin(dias[fechaObj.getDay()]));
    if(!horario){contenedor.innerHTML="<p>El odontólogo no tiene horarios configurados este día.</p>";return;}
    const inicio=minutosHorarioAdmin(horario.hora_inicio),fin=minutosHorarioAdmin(horario.hora_fin);
    let cantidad=0;
    for(let m=inicio;m+30<=fin;m+=30){
        const valor=horaFormatoAdmin(m),btn=document.createElement("button");
        btn.type="button";btn.className="btn-hora";btn.textContent=valor.slice(0,5);btn.dataset.valor=valor;
        btn.addEventListener("click",()=>{
            if(btn.disabled)return;
            contenedor.querySelectorAll(".btn-hora").forEach(x=>x.classList.remove("seleccionada"));
            btn.classList.add("seleccionada");
            document.getElementById(inputHora).value=valor;
            const feedback=document.getElementById(inputHora==="cita-hora"?"feedback-cita":"feedback-modificar-admin");
            const count=Number(btn.dataset.citasExistentes||0);
            if(feedback){
                feedback.textContent=count>0
                    ? `Aviso: ya existe ${count} ${count===1?"cita":"citas"} a esta hora. Puedes seleccionar este horario.`
                    : "";
                feedback.style.color="#9a6700";
            }
            if(typeof onSelect==="function")onSelect(valor,btn);
        });
        contenedor.appendChild(btn);cantidad++;
    }
    if(!cantidad)contenedor.innerHTML="<p>No hay horarios configurados para este día.</p>";
}
async function verificarDisponibilidadAdmin(fecha, odontologo, contenedor, horaOriginal=null, idCitaExcluir=null, solicitudTipo="nueva"){
    if(!fecha||!odontologo||!contenedor)return;
    const solicitud=solicitudTipo==="modificar"?++solicitudModAdmin:++solicitudNuevaAdmin;
    const botones=[...contenedor.querySelectorAll(".btn-hora")];
    botones.forEach(b=>{b.disabled=true;b.title="Consultando citas existentes...";});
    try{
        const {data,error}=await client.rpc("obtener_horarios_ocupados",{p_fecha:fecha});
        if(error)throw error;
        const citasHora=(data||[]).filter(c=>
            String(c.odontologo)===String(odontologo) &&
            String(c.id)!==String(idCitaExcluir) &&
            String(c.fecha_hora||"").startsWith(fecha)
        );
        if(solicitud!==(solicitudTipo==="modificar"?solicitudModAdmin:solicitudNuevaAdmin))return;
        botones.forEach(btn=>{
            const count=citasHora.filter(c=>{
                const raw=String(c.fecha_hora||"");
                return raw.includes("T")&&raw.split("T")[1].slice(0,8)===btn.dataset.valor;
            }).length;
            const pasada=horaYaPaso(fecha,btn.dataset.valor) && btn.dataset.valor!==horaOriginal;
            btn.disabled=pasada;
            btn.classList.remove("ocupada");
            btn.classList.toggle("con-citas",count>0);
            btn.classList.toggle("seleccionada",btn.dataset.valor===horaOriginal&&!pasada);
            btn.dataset.citasExistentes=String(count);
            btn.title=pasada
                ? "Este horario ya pasó"
                : count>0
                    ? `Ya existe ${count} ${count===1?"cita":"citas"} a esta hora. Puedes seleccionar este horario.`
                    : "Horario disponible";
            btn.style.backgroundColor=pasada?"#e2e8f0":"";
            btn.style.color=pasada?"#94a3b8":"";
            btn.style.cursor=pasada?"not-allowed":"pointer";
        });
    }catch(error){
        console.error("Error al consultar citas existentes:",error);
        if(solicitud!==(solicitudTipo==="modificar"?solicitudModAdmin:solicitudNuevaAdmin))return;
        botones.forEach(btn=>{
            const pasada=horaYaPaso(fecha,btn.dataset.valor)&&btn.dataset.valor!==horaOriginal;
            btn.disabled=pasada;
            btn.classList.remove("ocupada","con-citas");
            btn.dataset.citasExistentes="0";
            btn.title=pasada?"Este horario ya pasó":"No se pudo consultar cuántas citas existen; puedes seleccionar el horario.";
            btn.style.backgroundColor=pasada?"#e2e8f0":"";
            btn.style.color=pasada?"#94a3b8":"";
            btn.style.cursor=pasada?"not-allowed":"pointer";
        });
    }
}
async function cargarHorariosNuevaCitaAdmin(){
    const doctor=document.getElementById("cita-odontologo")?.value;
    const box=document.getElementById("horarios-contenedor");
    const solicitud=++solicitudNuevaAdmin;horariosNuevaCitaAdmin=[];
    if(box)box.innerHTML="<p>Consultando horarios del odontólogo...</p>";
    if(!doctor){if(box)box.innerHTML="<p>Selecciona un odontólogo.</p>";return;}
    try{
        const data=await obtenerConfiguracionHorariosAdmin(doctor);
        if(solicitud!==solicitudNuevaAdmin)return;
        horariosNuevaCitaAdmin=data;
        renderizarCalendario();
        const fecha=document.getElementById("cita-fecha")?.value;
        if(fecha)renderizarHorariosDisponibles(fecha);
        else if(box)box.innerHTML="<p>Selecciona una fecha para ver sus horarios.</p>";
    }catch(error){console.error(error);if(box)box.innerHTML="<p>No se pudieron cargar los horarios.</p>";}
}
function renderizarCalendario(){
    const grid=document.getElementById("dias-calendario"),titulo=document.getElementById("mes-año-display"),prev=document.getElementById("prev-month");
    if(!grid||!titulo)return;
    const hoy=new Date();hoy.setHours(0,0,0,0);grid.innerHTML="";titulo.textContent=`${nombresMeses[mesCal]} ${añoCal}`;
    const primer=new Date(añoCal,mesCal,1).getDay(),total=new Date(añoCal,mesCal+1,0).getDate();
    const dias=["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
    for(let n=1;n<=total;n++){
        const f=new Date(añoCal,mesCal,n),iso=fechaISOAdmin(f),div=document.createElement("div");
        div.className="cal-day";div.textContent=n;div.style.gridRowStart=Math.floor((n-1+primer)/7)+1;div.style.gridColumnStart=f.getDay()+1;
        const tiene=horariosNuevaCitaAdmin.some(h=>normalizarDiaAdmin(h.dia_semana)===normalizarDiaAdmin(dias[f.getDay()]));
        if(fechaSeleccionada&&f.getTime()===fechaSeleccionada.getTime())div.classList.add("seleccionado");
        if(f<hoy||!tiene||!document.getElementById("cita-odontologo")?.value)div.classList.add("disabled");
        else div.addEventListener("click",()=>seleccionarFechaCita(f,div));
        grid.appendChild(div);
    }
    if(prev)prev.disabled=mesCal===hoy.getMonth()&&añoCal===hoy.getFullYear();
}
function seleccionarFechaCita(fecha,elementoDiv){
    fechaSeleccionada=fecha;
    document.querySelectorAll("#dias-calendario .cal-day").forEach(x=>x.classList.remove("seleccionado"));
    elementoDiv.classList.add("seleccionado");
    const iso=fechaISOAdmin(fecha),d=String(fecha.getDate()).padStart(2,"0"),m=String(fecha.getMonth()+1).padStart(2,"0");
    document.getElementById("cita-fecha").value=iso;
    document.getElementById("texto-fecha-seleccionada").textContent=`${d}/${m}/${fecha.getFullYear()}`;
    document.getElementById("calendario-flotante").style.display="none";
    document.getElementById("cita-hora").value="";
    renderizarHorariosDisponibles(iso);
}
function renderizarHorariosDisponibles(fecha=document.getElementById("cita-fecha")?.value){
    const box=document.getElementById("horarios-contenedor");
    crearBotonesHorarioAdmin(box,horariosNuevaCitaAdmin,fecha,"cita-hora");
    if(fecha)verificarDisponibilidadAdmin(fecha,document.getElementById("cita-odontologo")?.value,box,null,null,"nueva");
}
const abrirModalCitaAdminAnterior=abrirModalCita;
async function abrirModalCita(){
    const modal=document.getElementById("modalNuevaCita");
    const form=document.getElementById("formNuevaCita");
    modal.style.display="flex";
    form?.reset();
    const hoy=new Date();
    hoy.setHours(0,0,0,0);
    const iso=fechaISOAdmin(hoy);
    document.getElementById("cita-fecha").value=iso;
    document.getElementById("cita-hora").value="";
    document.getElementById("texto-fecha-seleccionada").textContent=`${String(hoy.getDate()).padStart(2,"0")}/${String(hoy.getMonth()+1).padStart(2,"0")}/${hoy.getFullYear()}`;
    document.getElementById("calendario-flotante").style.display="none";
    document.getElementById("feedback-cita").textContent="";
    document.getElementById("horarios-contenedor").innerHTML="<p>Consultando horarios...</p>";
    fechaSeleccionada=hoy;
    mesCal=hoy.getMonth();añoCal=hoy.getFullYear();

    await cargarSelectsModalCita();
    configurarBusquedaPacienteCitaAdmin();
    const busqueda=document.querySelector(".busqueda-paciente-cita-admin");
    if(busqueda){busqueda.value="";busqueda.setCustomValidity("");}
    await cargarOdontologosModalesAdmin();
    await cargarHorariosNuevaCitaAdmin();
    renderizarCalendario();
    renderizarHorariosDisponibles(iso);
}
document.addEventListener("DOMContentLoaded",()=>{
    document.getElementById("cita-servicio")?.addEventListener("change",()=>{
        const select=document.getElementById("cita-servicio");
        const costo=document.getElementById("costo-cita-clicitas");
        const valor=select?.selectedOptions?.[0]?.dataset?.costo;
        if(costo)costo.textContent=`$${Number(valor||0).toFixed(2)} MXN`;
    });
    document.getElementById("cita-odontologo")?.addEventListener("change",async()=>{
        fechaSeleccionada=null;document.getElementById("cita-fecha").value="";document.getElementById("cita-hora").value="";
        document.getElementById("texto-fecha-seleccionada").textContent="Selecciona una fecha";
        await cargarHorariosNuevaCitaAdmin();
    });
    document.getElementById("mod-cita-odontologo-admin")?.addEventListener("change",async()=>{
        const fecha=document.getElementById("mod-cita-fecha-admin").value;
        document.getElementById("mod-cita-hora-admin").value="";
        if(!fecha)return;
        await renderizarHorariosModificarAdminAsync(fecha,null);
    });
});
async function renderizarHorariosModificarAdminAsync(fecha,horaOriginal=null){
    const doctor=document.getElementById("mod-cita-odontologo-admin")?.value;
    const box=document.getElementById("horarios-contenedor-mod-admin");
    const id=document.getElementById("mod-cita-id-admin")?.value;
    const citaOriginal=(citasAdminCache||[]).find(c=>String(c.id)===String(id));
    const horaOriginalMismaFecha=citaOriginal&&String(citaOriginal.fecha_hora||"").slice(0,10)===fecha
        ? String(citaOriginal.fecha_hora).split("T")[1]?.slice(0,8) : null;
    const horaAConservar=horaOriginal||horaOriginalMismaFecha;
    let config=[];
    try{config=await obtenerConfiguracionHorariosAdmin(doctor);}
    catch(e){console.error(e);if(box)box.innerHTML="<p>No se pudieron cargar los horarios del odontólogo.</p>";return;}
    crearBotonesHorarioAdmin(box,config,fecha,"mod-cita-hora-admin");
    await verificarDisponibilidadAdmin(fecha,doctor,box,horaAConservar,id,"modificar");
}
function verificarHorariosModificarAdmin(fecha,idCitaActual,horaOriginal=null){
    return renderizarHorariosModificarAdminAsync(fecha,horaOriginal);
}
function renderizarHorariosModificarAdmin(){
    const fecha=document.getElementById("mod-cita-fecha-admin")?.value;
    if(fecha)return renderizarHorariosModificarAdminAsync(fecha,document.getElementById("mod-cita-hora-admin")?.value||null);
}
function seleccionarFechaModificarAdmin(fecha,elemento){
    document.querySelectorAll("#dias-calendario-mod-admin .cal-day").forEach(x=>x.classList.remove("seleccionado"));
    elemento.classList.add("seleccionado");
    document.getElementById("mod-cita-fecha-admin").value=fecha;
    const [a,m,d]=fecha.split("-");
    document.getElementById("texto-fecha-seleccionada-mod-admin").textContent=`${d}/${m}/${a}`;
    cerrarCalendarioModificarAdmin();
    document.getElementById("mod-cita-hora-admin").value="";
    renderizarHorariosModificarAdminAsync(fecha,null);
}
const abrirModalModificarAdminAnterior=abrirModalModificarAdmin;
async function abrirModalModificarAdmin(idCita){
    const cita=citasAdminCache.find(c=>String(c.id)===String(idCita));
    if(!cita){alert("No se encontró la cita.");return;}
    const paciente=pacientesAdminCache.find(p=>String(p.id)===String(cita.paciente));
    await cargarOdontologosModalesAdmin();
    const servicio=serviciosAdminCache.find(s=>String(s.id)===String(cita.servicio));
    const select=document.getElementById("mod-cita-servicio-admin");
    select.innerHTML='<option value="" disabled>Selecciona servicio</option>'+serviciosAdminCache.map(s=>`<option value="${s.id}">${s.nombre} ($${s.costo||0} MXN)</option>`).join("");
    document.getElementById("mod-cita-id-admin").value=cita.id;
    document.getElementById("mod-cita-paciente-admin").value=paciente?`${paciente.nombre||""} ${paciente.apellido||""}`.trim():"Paciente no encontrado";
    document.getElementById("mod-cita-servicio-admin").value=cita.servicio;
    document.getElementById("mod-cita-odontologo-admin").value=cita.odontologo||"";
    const raw=String(cita.fecha_hora),fecha=raw.split("T")[0],hora=(raw.split("T")[1]||"").slice(0,8);
    const [a,m,d]=fecha.split("-");
    document.getElementById("mod-cita-fecha-admin").value=fecha;
    document.getElementById("mod-cita-hora-admin").value=hora;
    document.getElementById("texto-fecha-seleccionada-mod-admin").textContent=`${d}/${m}/${a}`;
    calendarioModificarAdmin.mes=Number(m)-1;calendarioModificarAdmin.anio=Number(a);
    document.getElementById("costo-mod-cita-admin").textContent=`$${Number(servicio?.costo||0).toFixed(2)} MXN`;
    document.getElementById("modalModificarCitaAdmin").style.display="flex";
    renderizarCalendarioModificarAdmin();
    renderizarHorariosModificarAdminAsync(fecha,hora);
}


document.getElementById("formNuevaCita")?.addEventListener("submit",async function(e){
    e.preventDefault();e.stopImmediatePropagation();
    const feedback=document.getElementById("feedback-cita"),btn=document.getElementById("btnConfirmarCita");
    const paciente=document.getElementById("cita-paciente").value;
    const servicio=document.getElementById("cita-servicio").value;
    const odontologo=document.getElementById("cita-odontologo").value;
    const fecha=document.getElementById("cita-fecha").value;
    const hora=document.getElementById("cita-hora").value;

    if(!paciente||!servicio||!odontologo||!fecha||!hora){
        feedback.style.color="#dc2626";
        feedback.textContent="Completa los campos y selecciona un horario.";
        return;
    }
    if(horaYaPaso(fecha,hora)){
        feedback.style.color="#dc2626";
        feedback.textContent="Ese horario ya pasó. Selecciona otro.";
        await verificarDisponibilidadAdmin(fecha,odontologo,document.getElementById("horarios-contenedor"),null,null,"nueva");
        return;
    }

    try{
        btn.disabled=true;
        feedback.style.color="#2563eb";
        feedback.textContent="Verificando citas existentes...";
        let existentes=0;
        try{
            const {data,error}=await client.rpc("obtener_horarios_ocupados",{p_fecha:fecha});
            if(error)throw error;
            existentes=(data||[]).filter(c=>
                String(c.odontologo)===String(odontologo) &&
                String(c.fecha_hora||"").startsWith(fecha) &&
                String(c.fecha_hora||"").split("T")[1]?.slice(0,8)===hora
            ).length;
        }catch(consultaError){
            console.warn("No se pudo consultar cuántas citas existen en el horario:",consultaError);
        }

        if(horaYaPaso(fecha,hora)){
            feedback.style.color="#dc2626";
            feedback.textContent="Ese horario ya pasó. Selecciona otro.";
            await verificarDisponibilidadAdmin(fecha,odontologo,document.getElementById("horarios-contenedor"),null,null,"nueva");
            return;
        }

        feedback.style.color=existentes>0?"#9a6700":"#2563eb";
        feedback.textContent=existentes>0
            ? `Aviso: ya existe ${existentes} ${existentes===1?"cita":"citas"} a esta hora. Se permitirá agendar otra.`
            : "Agendando cita...";

        const {error:insertError}=await client.from("Citas").insert([{
            fecha_hora:`${fecha}T${hora}`,
            estado:"PENDIENTE",
            paciente:Number(paciente),
            odontologo:Number(odontologo),
            servicio:Number(servicio)
        }]);
        if(insertError)throw insertError;

        feedback.style.color="#16a34a";
        feedback.textContent="¡Cita agendada exitosamente!";
        setTimeout(()=>window.location.reload(),900);
    }catch(err){
        console.error(err);
        feedback.style.color="#dc2626";
        feedback.textContent=err.code==="23505"&&String(err.message||"").includes("idx_cita_unica_1_dia")
            ?"No se pudo agendar: un paciente no puede tener dos citas en un día."
            :"No se pudo agendar: "+err.message;
    }finally{
        btn.disabled=false;
    }
},true);
