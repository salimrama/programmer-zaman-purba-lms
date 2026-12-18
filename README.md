# Programmer Zaman Purba LMS

## Menjalankan Semua Layanan + Tunnel Cloudflare

Pastikan `docker`, `docker compose` v2, `curl`, `cloudflared`, dan file `.env` sudah tersedia. Lalu jalankan:

```bash
./scripts/mulai.sh
```

Perintah tersebut akan menyalakan `app`, `db`, dan `mailpit` lewat Docker Compose, menjalankan Cloudflare Quick Tunnel ke `http://localhost:3000`, memperbarui `BETTER_AUTH_URL` di `.env` dengan URL publik terbaru, membuat ulang container `app`, lalu menampilkan URL publik yang siap dibuka.

```bash
./scripts/mulai.sh --build   # bangun ulang image aplikasi sebelum dijalankan
./scripts/mulai.sh status    # cek container, tunnel, dan URL publik
./scripts/mulai.sh stop      # hentikan tunnel Cloudflare saja
./scripts/mulai.sh down      # hentikan tunnel dan semua container
```

Bisa juga lewat npm: `npm run mulai`, `npm run mulai:build`, `npm run mulai:status`, `npm run mulai:stop`, `npm run mulai:down`.

Catatan: Quick Tunnel membuat URL `https://*.trycloudflare.com` baru setiap kali dijalankan, jadi selalu buka URL terbaru yang dicetak skrip.

---

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
