import os from 'node:os';
import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function getLanIp() {
    if (process.env.VITE_DEV_HOST) {
        return process.env.VITE_DEV_HOST;
    }

    const interfaces = os.networkInterfaces();
    const candidates = [];

    for (const [name, entries] of Object.entries(interfaces)) {
        if (!entries) {
            continue;
        }

        const isVirtual = /vethernet|wsl|docker|vmware|virtualbox|tailscale|loopback/i.test(name);

        for (const entry of entries) {
            if (entry.family === 'IPv4' && !entry.internal) {
                candidates.push({ address: entry.address, isVirtual });
            }
        }
    }

    return candidates.find((c) => !c.isVirtual)?.address ?? candidates[0]?.address ?? 'localhost';
}

export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/css/app.css', 'resources/js/app.jsx'],
            refresh: true,
        }),
        react(),
        tailwindcss(),
    ],
    server: {
        host: '0.0.0.0',
        cors: true,
        hmr: {
            host: getLanIp(),
        },
        watch: {
            ignored: ['**/storage/framework/views/**'],
        },
    },
});
