import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // This allows network connections
    proxy: {
      '/binance-proxy': {
        // ERROR WAS LIKELY HERE: Ensure 'https://' is present and URL is exact
        target: 'https://testnet.binancefuture.com', 
        changeOrigin: true,
        secure: false, // Helps avoid some SSL handshake errors locally
        rewrite: (path) => path.replace(/^\/binance-proxy/, ''),
      },
    },
  },
});