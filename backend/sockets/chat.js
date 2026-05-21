// ============================================================
// sockets/chat.js — Lógica de eventos del chat en tiempo real
// ============================================================

const COLORES = [
    '#E74C3C', // Rojo
    '#3498DB', // Azul
    '#2ECC71', // Verde
    '#F39C12', // Naranja
    '#9B59B6', // Morado
    '#1ABC9C', // Turquesa
    '#E91E63', // Rosa
    '#FF5722'  // Naranja oscuro
];

function escaparHTML(texto) {
    return texto
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Devuelve un nombre enmascarado para logs (no guarda contenido sensible)
function enmascararNombre(nombre) {
    if (!nombre) return '';
    return nombre.length > 1 ? `${nombre[0]}***` : '*';
}

// Logger seguro: en producción evita imprimir contenido de usuarios
const isProd = process.env.NODE_ENV === 'production';
function safeLog(etiqueta, meta = {}) {
    if (isProd) return; // silenciar completamente en producción
    // En desarrollo, imprimimos solo metadatos no sensibles
    const parts = [`[${etiqueta}]`];
    if (meta.socketId) parts.push(`socket=${meta.socketId}`);
    if (meta.tipo) parts.push(`tipo=${meta.tipo}`);
    if (meta.longitud != null) parts.push(`len=${meta.longitud}`);
    if (meta.detalle) parts.push(meta.detalle);
    console.log(parts.join(' '));
}

const MAX_MESSAGE_LENGTH = 1000; // límite razonable
const MIN_MESSAGE_LENGTH = 1; // mínimo de caracteres para mensaje

// Nombre de usuario: longitudes razonables
const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 50;

function obtenerHora() {
    const ahora = new Date();
    const horas = String(ahora.getHours()).padStart(2, '0');
    const minutos = String(ahora.getMinutes()).padStart(2, '0');
    return `${horas}:${minutos}`;
}

function configurarSockets(io) {
    let contadorColor = 0;
    const usuarios = {};

    io.on('connection', (socket) => {
        safeLog('nueva_conexion', { socketId: socket.id, tipo: 'conexion' });

        // --- USUARIO SE REGISTRA ---
        socket.on('registrar_usuario', (nombre) => {
            if (typeof nombre !== 'string') {
                socket.emit('registro_error', { motivo: 'Nombre inválido' });
                return;
            }

            const nombreTrim = nombre.trim();
            if (nombreTrim.length < NAME_MIN_LENGTH || nombreTrim.length > NAME_MAX_LENGTH) {
                socket.emit('registro_error', { motivo: 'Nombre debe tener entre ' + NAME_MIN_LENGTH + ' y ' + NAME_MAX_LENGTH + ' caracteres' });
                safeLog('registro_fallido', { socketId: socket.id, detalle: `len=${nombreTrim.length}`, tipo: 'registro' });
                return;
            }

            // permitir caracteres Unicode de letra/número y algunos símbolos
            const nombreValido = /^[\p{L}\p{N} ._\-]+$/u.test(nombreTrim);
            if (!nombreValido) {
                socket.emit('registro_error', { motivo: 'Nombre contiene caracteres no permitidos' });
                safeLog('registro_fallido', { socketId: socket.id, detalle: `caracteres_invalidos`, tipo: 'registro' });
                return;
            }

            const nombreSeguro = escaparHTML(nombreTrim);
            const color = COLORES[contadorColor % COLORES.length];
            contadorColor++;

            usuarios[socket.id] = {
                nombre: nombreSeguro,
                color: color
            };

            safeLog('usuario_registrado', { socketId: socket.id, detalle: `nombre=${enmascararNombre(nombreSeguro)}`, tipo: 'registro' });

            const usuariosActivos = Object.keys(usuarios).length;

            // Enviar confirmación al usuario
            socket.emit('usuario_registrado', {
                nombre: nombreSeguro,
                color: color,
                usuariosConectados: usuariosActivos
            });

            // Notificar a TODOS sobre la nueva conexión
            io.emit('mensaje_sistema', {
                texto: `${nombreSeguro} se ha unido al chat 👋`,
                hora: obtenerHora(),
                usuariosConectados: usuariosActivos
            });

            // Notificar el conteo actualizado
            io.emit('usuarios_actualizados', usuariosActivos);
        });

        // --- USUARIO ENVÍA UN MENSAJE ---
        socket.on('enviar_mensaje', (texto) => {
            const usuario = usuarios[socket.id];
            if (!usuario) return;

            if (typeof texto !== 'string') return;
            const textoTrim = texto.trim();
            if (!textoTrim) return;
            if (textoTrim.length < MIN_MESSAGE_LENGTH) return; // descarta mensajes demasiado cortos
            if (textoTrim.length > MAX_MESSAGE_LENGTH) return; // descarta mensajes demasiado largos

            const textoSeguro = escaparHTML(textoTrim);

            // No imprimimos el contenido del mensaje en los logs por privacidad
            safeLog('enviar_mensaje', { socketId: socket.id, longitud: textoSeguro.length, tipo: 'mensaje' });

            io.emit('nuevo_mensaje', {
                nombre: usuario.nombre,
                color: usuario.color,
                texto: textoSeguro,
                hora: obtenerHora()
            });
        });

        // --- USUARIO ENVÍA UN EMOJI ---
        socket.on('enviar_emoji', (datos) => {
            const usuario = usuarios[socket.id];
            if (!usuario) return;

            if (datos.tipo === 'imagen' && datos.archivo) {
                // Seguridad: evitar traversal y validar existencia en la carpeta /emojis
                const path = require('path');
                const fs = require('fs');
                const emojisDir = path.join(__dirname, '..', '..', 'emojis');

                // Normalizar y quedarnos con el basename (evita ../)
                const nombreArchivo = path.basename(String(datos.archivo));

                // Rechaza nombres muy largos
                if (nombreArchivo.length > 200) return;

                const candidato = path.join(emojisDir, nombreArchivo);
                try {
                    if (!fs.existsSync(candidato)) {
                        safeLog('emoji_no_encontrado', { socketId: socket.id, detalle: `archivo=${nombreArchivo}`, tipo: 'emoji' });
                        return;
                    }
                } catch (err) {
                    return;
                }

                // Emitir sin loggear el nombre completo en producción
                safeLog('enviar_emoji', { socketId: socket.id, tipo: 'emoji' });

                io.emit('nuevo_emoji', {
                    nombre: usuario.nombre,
                    color: usuario.color,
                    archivo: nombreArchivo,
                    hora: obtenerHora()
                });
            }
        });

        // --- USUARIO SE DESCONECTA MANUALMENTE ---
        socket.on('desconectar_usuario', () => {
            const usuario = usuarios[socket.id];
            if (usuario) {
                safeLog('usuario_desconectado', { socketId: socket.id, detalle: `nombre=${enmascararNombre(usuario.nombre)}`, tipo: 'desconectar' });
                delete usuarios[socket.id];

                const usuariosActivos = Object.keys(usuarios).length;

                io.emit('mensaje_sistema', {
                    texto: `${usuario.nombre} ha salido del chat 👋`,
                    hora: obtenerHora(),
                    usuariosConectados: usuariosActivos
                });

                io.emit('usuarios_actualizados', usuariosActivos);
            }
        });

        // --- USUARIO SE DESCONECTA POR DESCONEXIÓN DE RED ---
        socket.on('disconnect', () => {
            const usuario = usuarios[socket.id];

            if (usuario) {
                safeLog('usuario_desconectado_red', { socketId: socket.id, detalle: `nombre=${enmascararNombre(usuario.nombre)}`, tipo: 'desconectar_red' });

                const usuariosActivos = Object.keys(usuarios).length;

                io.emit('mensaje_sistema', {
                    texto: `${usuario.nombre} ha salido del chat 👋`,
                    hora: obtenerHora(),
                    usuariosConectados: usuariosActivos
                });

                io.emit('usuarios_actualizados', usuariosActivos);

                delete usuarios[socket.id];
            }
        });
    });
}

module.exports = configurarSockets;