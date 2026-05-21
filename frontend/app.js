// ============================================================
// app.js — Lógica del frontend del Chat Online Mejorado
// ============================================================

const socket = io();

// --- DEBUGGING ---
socket.on('connect', () => {
    console.log('✅ Conectado al servidor Socket.IO');
});

socket.on('disconnect', () => {
    console.log('❌ Desconectado del servidor');
});

socket.on('connect_error', (error) => {
    console.error('❌ Error de conexión:', error);
});

// --- REFERENCIAS A ELEMENTOS DEL HTML ---
const pantallaLogin = document.getElementById('pantalla-login');
const pantallaChat = document.getElementById('pantalla-chat');

// Elementos del login
const inputNombre = document.getElementById('input-nombre');
const btnEntrar = document.getElementById('btn-entrar');
const errorNombre = document.getElementById('error-nombre');

// Elementos del chat
const areaMensajes = document.getElementById('area-mensajes');
const inputMensaje = document.getElementById('input-mensaje');
const btnEnviar = document.getElementById('btn-enviar');
const nombreHeader = document.getElementById('nombre-usuario');
const btnSalir = document.getElementById('btn-salir');
const emojisGrid = document.getElementById('emojis-grid');
const usuariosCount = document.getElementById('usuarios-count');

// --- VARIABLES GLOBALES ---
let miNombre = '';
let miColor = '';
let usuariosConectados = 0;

// ============================================================
// CARGAR EMOJIS DESDE EL SERVIDOR
// ============================================================

async function cargarEmojis() {
    try {
        const response = await fetch('/emojis');
        
        if (!response.ok) {
            console.warn('No se pudieron cargar los emojis');
            return;
        }
        
        const emojis = await response.json();
        
        emojisGrid.innerHTML = '';
        
        emojis.forEach(emoji => {
            const btn = document.createElement('button');
            btn.className = 'emoji-btn';
            btn.title = emoji.nombre || emoji.archivo;
            
            // Crear imagen o usar emoji directamente
            if (emoji.tipo === 'imagen') {
                const img = document.createElement('img');
                img.src = `/emojis/${emoji.archivo}`;
                img.alt = emoji.nombre || emoji.archivo;
                img.style.width = '100%';
                img.style.height = '100%';
                img.style.objectFit = 'contain';
                btn.appendChild(img);
            } else {
                btn.textContent = emoji.archivo;
            }
            
            btn.addEventListener('click', () => {
                if (emoji.tipo === 'imagen') {
                    socket.emit('enviar_emoji', {
                        tipo: 'imagen',
                        archivo: emoji.archivo
                    });
                } else {
                    socket.emit('enviar_mensaje', emoji.archivo);
                }
            });
            
            emojisGrid.appendChild(btn);
        });
    } catch (error) {
        console.error('Error cargando emojis:', error);
    }
}

// ============================================================
// PANTALLA DE LOGIN - LÓGICA
// ============================================================

btnEntrar.addEventListener('click', () => {
    entrarAlChat();
});

inputNombre.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') entrarAlChat();
});

function entrarAlChat() {
    const nombre = inputNombre.value.trim();

    if (!nombre) {
        mostrarError('Por favor escribe tu nombre de usuario');
        inputNombre.focus();
        return;
    }

    if (nombre.length < 2) {
        mostrarError('El nombre debe tener al menos 2 caracteres');
        inputNombre.focus();
        return;
    }

    if (nombre.length > 25) {
        mostrarError('El nombre no puede exceder 25 caracteres');
        inputNombre.focus();
        return;
    }

    errorNombre.textContent = '';
    console.log('📤 Enviando evento: registrar_usuario con nombre:', nombre);
    socket.emit('registrar_usuario', nombre);
}

function mostrarError(mensaje) {
    errorNombre.textContent = '⚠️ ' + mensaje;
}

// ============================================================
// EVENTOS RECIBIDOS DESDE EL SERVIDOR
// ============================================================

socket.on('usuario_registrado', (datos) => {
    console.log('✅ Evento recibido: usuario_registrado', datos);
    
    miNombre = datos.nombre;
    miColor = datos.color;
    usuariosConectados = datos.usuariosConectados;

    // Actualizar header
    nombreHeader.textContent = miNombre;
    nombreHeader.style.color = miColor;
    actualizarConteoDatos();

    // Cambiar pantalla
    console.log('🔄 Cambiando pantalla...');
    pantallaLogin.classList.add('oculto');
    pantallaChat.classList.remove('oculto');
    
    console.log('✅ Pantalla cambiada, mostrando chat');

    // Cargar emojis
    cargarEmojis();

    inputMensaje.focus();
});

socket.on('nuevo_mensaje', (datos) => {
    const esMio = datos.nombre === miNombre;
    mostrarMensaje(datos, esMio);
});

socket.on('nuevo_emoji', (datos) => {
    mostrarEmoji(datos);
});

socket.on('mensaje_sistema', (datos) => {
    mostrarMensajeSistema(datos.texto, datos.hora);
    if (datos.usuariosConectados !== undefined) {
        usuariosConectados = datos.usuariosConectados;
        actualizarConteoDatos();
    }
});

socket.on('usuarios_actualizados', (cantidad) => {
    usuariosConectados = cantidad;
    actualizarConteoDatos();
});

// ============================================================
// ENVIAR MENSAJES
// ============================================================

btnEnviar.addEventListener('click', () => {
    enviarMensaje();
});

inputMensaje.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        enviarMensaje();
    }
});

function enviarMensaje() {
    const texto = inputMensaje.value.trim();

    if (!texto) return;

    socket.emit('enviar_mensaje', texto);
    inputMensaje.value = '';
    inputMensaje.focus();
}

// ============================================================
// SALIR DEL CHAT
// ============================================================

btnSalir.addEventListener('click', () => {
    if (confirm('¿Seguro que deseas salir del chat?')) {
        socket.emit('desconectar_usuario');
        location.reload();
    }
});

// ============================================================
// MOSTRAR MENSAJES EN EL DOM
// ============================================================

function mostrarMensaje(datos, esMio) {
    const burbuja = document.createElement('div');
    burbuja.classList.add('mensaje-burbuja', esMio ? 'propio' : 'otro');

    // Cabecera con punto de color y nombre (visible para todos)
    const cabecera = document.createElement('div');
    cabecera.classList.add('mensaje-cabecera');
    const dot = document.createElement('span');
    dot.classList.add('mensaje-dot');
    dot.style.background = datos.color || '#999';
    const nombreSpan = document.createElement('span');
    nombreSpan.classList.add('mensaje-nombre');
    nombreSpan.textContent = datos.nombre;
    cabecera.appendChild(dot);
    cabecera.appendChild(nombreSpan);
    burbuja.appendChild(cabecera);

    const contenido = document.createElement('div');
    contenido.classList.add('mensaje-contenido');
    contenido.textContent = datos.texto;
    burbuja.appendChild(contenido);

    const hora = document.createElement('span');
    hora.classList.add('mensaje-hora');
    hora.textContent = datos.hora;
    burbuja.appendChild(hora);

    areaMensajes.appendChild(burbuja);
    scrollAlFinal();
}

function mostrarEmoji(datos) {
    const esMio = datos.nombre === miNombre;
    const burbuja = document.createElement('div');
    burbuja.classList.add('mensaje-burbuja', esMio ? 'propio' : 'otro');

    // Cabecera con punto y nombre
    const cabecera = document.createElement('div');
    cabecera.classList.add('mensaje-cabecera');
    const dot = document.createElement('span');
    dot.classList.add('mensaje-dot');
    dot.style.background = datos.color || '#999';
    const nombreSpan = document.createElement('span');
    nombreSpan.classList.add('mensaje-nombre');
    nombreSpan.textContent = datos.nombre;
    cabecera.appendChild(dot);
    cabecera.appendChild(nombreSpan);
    burbuja.appendChild(cabecera);

    const contenido = document.createElement('div');
    contenido.classList.add('mensaje-contenido', 'mensaje-emoji');

    const wrapper = document.createElement('div');
    wrapper.classList.add('emoji-wrapper');
    const img = document.createElement('img');
    img.src = `/emojis/${datos.archivo}`;
    img.alt = 'emoji';
    wrapper.appendChild(img);

    contenido.appendChild(wrapper);
    burbuja.appendChild(contenido);

    const hora = document.createElement('span');
    hora.classList.add('mensaje-hora');
    hora.textContent = datos.hora;
    burbuja.appendChild(hora);

    areaMensajes.appendChild(burbuja);
    scrollAlFinal();
}

function mostrarMensajeSistema(texto, hora) {
    const div = document.createElement('div');
    div.classList.add('mensaje-sistema');
    div.textContent = `${texto} · ${hora}`;
    areaMensajes.appendChild(div);
    scrollAlFinal();
}

function scrollAlFinal() {
    setTimeout(() => {
        areaMensajes.scrollTop = areaMensajes.scrollHeight;
    }, 0);
}

// ============================================================
// ACTUALIZAR DATOS
// ============================================================

function actualizarConteoDatos() {
    const texto = usuariosConectados === 1 ? 'usuario' : 'usuarios';
    usuariosCount.textContent = `${usuariosConectados} ${texto}`;
}