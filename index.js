const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');

// LISTA DE PALAVRÕES (Altere ou adicione as palavras que quiser bloquear, sempre em minúsculo)
const PALAVROES_PROIBIDOS = ['palavrao1', 'palavrao2', 'xingamento3'];

async function iniciarBot() {
    const { state, saveCreds } = await useMultiFileAuthState('session_auth');

    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: true 
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const deveriaReconectar = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Conexão fechada. Reconectando:', deveriaReconectar);
            if (deveriaReconectar) iniciarBot();
        } else if (connection === 'open') {
            console.log('Bot conectado com sucesso!');
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        try {
            const msg = m.messages;
            if (!msg.message || msg.key.fromMe) return;

            const deUmGrupo = msg.key.remoteJid.endsWith('@g.us');
            if (!deUmGrupo) return; 

            const tipoMensagem = Object.keys(msg.message);
            let deveApagar = false;

            // Bloqueia figurinhas
            if (tipoMensagem === 'stickerMessage') {
                deveApagar = true;
            }

            // Bloqueia GIFs
            if (tipoMensagem === 'videoMessage' && msg.message.videoMessage?.gifPlayback === true) {
                deveApagar = true;
            }

            // Bloqueia Palavrões no texto
            let texto = msg.message.conversation || 
                        msg.message.extendedTextMessage?.text || 
                        msg.message.imageMessage?.caption || 
                        msg.message.videoMessage?.caption || "";
            
            texto = texto.toLowerCase();

            if (PALAVROES_PROIBIDOS.some(palavra => texto.includes(palavra))) {
                deveApagar = true;
            }

            if (deveApagar) {
                await sock.sendMessage(msg.key.remoteJid, {
                    delete: {
                        remoteJid: msg.key.remoteJid,
                        fromMe: false,
                        id: msg.key.id,
                        participant: msg.key.participant
                    }
                });
            }
        } catch (erro) {
            // Ignora erros de permissão
        }
    });
}

iniciarBot();
