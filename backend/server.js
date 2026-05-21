// ============================================================
// server.js — Servidor del Chat Online Mejorado
// ============================================================

const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const configurarSockets = require('./sockets/chat');

const app = express();
const server = http.createServer(app);

const { Server } = require('socket.io');
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

// --- SERVIR ARCHIVOS ESTÁTICOS ---
app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.use('/emojis', express.static(path.join(__dirname, '..', 'emojis')));

// --- RUTA PRINCIPAL ---
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

// --- ENDPOINT: OBTENER LISTA DE EMOJIS ---
app.get('/emojis', (req, res) => {
    const emojisDir = path.join(__dirname, '..', 'emojis');

    try {
        const archivos = fs.readdirSync(emojisDir);
        
        const emojis = archivos
            .filter(archivo => {
                const ext = path.extname(archivo).toLowerCase();
                return ext === '.png' || ext === '.jpg' || ext === '.jpeg';
            })
            .map(archivo => ({
                archivo: archivo,
                nombre: path.basename(archivo, path.extname(archivo)),
                tipo: 'imagen'
            }))
            .sort((a, b) => a.archivo.localeCompare(b.archivo));

        res.json(emojis);
    } catch (error) {
        console.error('Error leyendo carpeta de emojis:', error);
        res.json([]);
    }
});

// --- CONFIGURAR SOCKETS ---
configurarSockets(io);

// --- INICIAR SERVIDOR ---
const PUERTO = process.env.PORT || 3000;

const isProd = process.env.NODE_ENV === 'production';

server.listen(PUERTO, '0.0.0.0', () => {
    if (!isProd) {
        console.log('==========================================');
        console.log(`✅ Servidor corriendo en el puerto ${PUERTO}`);
        console.log(`🌐 Acceso local:    http://localhost:${PUERTO}`);
        console.log(`📡 Acceso en red:   http://TU_IP:${PUERTO}`);
        console.log('==========================================');
    } else {
        console.log(`Servidor iniciado en puerto ${PUERTO}`);
    }
});