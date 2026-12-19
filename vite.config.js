import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/afyalink-ccms/',   // Must be the repository name, with slashes on both sides
})