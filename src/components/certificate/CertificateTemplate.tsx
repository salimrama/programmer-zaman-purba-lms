"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export interface CertificateTemplateProps {
    studentName: string;
    courseName: string;
    issueDate: string;
    certificateCode: string;
    signerName?: string;
    signerTitle?: string;
    signatureUrl?: string;
    className?: string;
}

const BASE_WIDTH = 1123;
const BASE_HEIGHT = 794;

function sanitizeImageUrl(url?: string): string | null {
    if (!url) return null;
    const trimmed = url.trim();
    if (!trimmed) return null;
    if (
        /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
        /^https?:\/\/[^\s"'<>]+$/i.test(trimmed) ||
        /^\/(?!\/)[^\s"'<>]*$/.test(trimmed)
    ) {
        return trimmed;
    }
    return null;
}

function getStudentNameFontSize(name: string): number {
    const len = name.trim().length;
    if (len <= 22) return 64;
    if (len <= 30) return 52;
    if (len <= 40) return 42;
    return 34;
}

function getCourseNameFontSize(title: string): number {
    const len = title.trim().length;
    if (len <= 30) return 38;
    if (len <= 44) return 32;
    if (len <= 60) return 27;
    return 23;
}

function buildSealPoints(
    cx = 50,
    cy = 50,
    points = 32,
    outerR = 46,
    innerR = 41
): string {
    const total = points * 2;
    const coords: string[] = [];
    for (let i = 0; i < total; i++) {
        const angle = (Math.PI * i) / points - Math.PI / 2;
        const radius = i % 2 === 0 ? outerR : innerR;
        coords.push(
            `${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`
        );
    }
    return coords.join(" ");
}

function buildWaves(
    startY: number,
    count: number,
    gap: number,
    amplitude: number,
    phaseShift: number
): string[] {
    return Array.from({ length: count }, (_, i) => {
        const y = startY + i * gap;
        const offset = i * phaseShift;
        return `M -20 ${y} C 220 ${y - amplitude + offset}, 420 ${y + amplitude * 1.15}, 640 ${y + offset * 0.6} C 860 ${y - amplitude * 1.1}, 1020 ${y + amplitude * 0.9}, 1150 ${y - amplitude * 0.45}`;
    });
}

export function CertificateTemplate({
    studentName,
    courseName,
    issueDate,
    certificateCode,
    signerName = "Salim Ramadhan",
    signerTitle = "Founder, Programmer Zaman Purba",
    signatureUrl,
    className = "",
}: CertificateTemplateProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);
    const rawId = useId();
    const sealGradientId = `seal-gold-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const update = () => {
            if (el.clientWidth > 0) {
                setScale(el.clientWidth / BASE_WIDTH);
            }
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const topWaves = useMemo(() => buildWaves(30, 10, 8.5, 34, 2.2), []);
    const bottomWaves = useMemo(() => buildWaves(668, 12, 8.5, 28, -2.0), []);
    const sealPoints = useMemo(() => buildSealPoints(50, 50, 32, 46, 41), []);
    const safeSignatureUrl = sanitizeImageUrl(signatureUrl);

    const nameFontSize = getStudentNameFontSize(studentName);
    const courseFontSize = getCourseNameFontSize(courseName);

    return (
        <div
            ref={containerRef}
            className={`relative w-full overflow-hidden rounded-lg border-2 border-[#182218] bg-[#FAF9F5] ${className}`}
            style={{ aspectRatio: "297 / 210" }}
        >
            <div
                className="relative origin-top-left select-none bg-[#FAF9F5]"
                style={{
                    width: `${BASE_WIDTH}px`,
                    height: `${BASE_HEIGHT}px`,
                    transform: `scale(${scale})`,
                    fontFamily: "var(--font-jakarta, 'Plus Jakarta Sans', system-ui, sans-serif)",
                }}
            >
                <svg
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    viewBox="0 0 1123 794"
                    preserveAspectRatio="none"
                    xmlns="http://www.w3.org/2000/svg"
                >
                    <g>
                        {topWaves.map((d, idx) => (
                            <path
                                key={`t-${idx}`}
                                d={d}
                                fill="none"
                                stroke="#C6D1C9"
                                strokeWidth="1"
                                opacity="0.62"
                            />
                        ))}
                    </g>
                    <g>
                        {bottomWaves.map((d, idx) => (
                            <path
                                key={`b-${idx}`}
                                d={d}
                                fill="none"
                                stroke="#C6D1C9"
                                strokeWidth="1"
                                opacity="0.62"
                            />
                        ))}
                    </g>

                    <rect
                        x="28"
                        y="26"
                        width="1067"
                        height="742"
                        fill="none"
                        stroke="#124D33"
                        strokeWidth="2"
                    />

                    <g>
                        <polygon points="0,0 226,0 148,96 0,218" fill="#0B3324" />
                        <polygon points="0,0 92,0 64,76 0,132" fill="#12422F" />
                        <polygon points="92,0 162,0 114,76 64,76" fill="#236E47" />
                        <polygon points="162,0 226,0 148,96 114,76" fill="#5D9E4E" />
                        <polygon points="0,0 64,76 0,132" fill="#1E6844" />
                        <polygon points="114,76 162,0 148,96" fill="#2C794B" />
                        <polygon points="0,132 64,76 114,76 148,96 0,218" fill="#0D3A29" />
                    </g>

                    <g>
                        <polygon points="1123,794 824,794 990,655 1123,554" fill="#0C3224" />
                        <polygon points="824,794 934,794 990,655" fill="#77B64A" />
                        <polygon points="934,794 1020,794 990,655" fill="#1E6B44" />
                        <polygon points="1123,554 990,655 1042,724 1123,662" fill="#144E36" />
                        <polygon
                            points="1123,554 990,655 1068,618"
                            fill="#2D7B4E"
                            opacity="0.72"
                        />
                        <polygon points="1020,794 1123,794 1042,724 990,655" fill="#0D3928" />
                        <polygon points="1042,724 1123,794 1123,662" fill="#08241A" />
                    </g>
                </svg>

                <div className="relative z-10 flex h-full w-full flex-col items-center justify-between px-[90px] pb-[56px] pt-[64px] text-center">
                    <div className="mt-2 flex flex-col items-center gap-[26px]">
                        <div className="inline-flex items-center gap-[10px]">
                            <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[9px] bg-[#182218]">
                                <span className="h-[14px] w-[14px] rounded-[3px] bg-[#B8E356]" />
                            </span>
                            <span className="text-[20px] font-extrabold tracking-[-0.015em] text-[#182218]">
                                Programmer Zaman Purba
                            </span>
                        </div>

                        <h1
                            className="text-[48px] font-bold uppercase leading-[1.1] tracking-[0.03em] text-[#0F4A33]"
                            style={{
                                fontFamily: "var(--font-playfair, 'Playfair Display', Georgia, serif)",
                            }}
                        >
                            Sertifikat Kelulusan
                        </h1>
                    </div>

                    <div className="mt-1 flex w-full flex-col items-center">
                        <span className="mb-[18px] text-[12px] font-bold uppercase tracking-[0.22em] text-[#182218]">
                            Diberikan kepada
                        </span>

                        <div
                            className="max-w-[850px] break-words font-bold leading-[1.12] text-[#182218]"
                            style={{
                                fontFamily: "var(--font-playfair, 'Playfair Display', Georgia, serif)",
                                fontSize: `${nameFontSize}px`,
                            }}
                        >
                            {studentName}
                        </div>

                        <div className="relative mx-auto mb-[26px] mt-[20px] flex h-[1px] w-[560px] items-center justify-center bg-[#B6BFB8]">
                            <span className="absolute h-[5px] w-[54px] rounded-[2px] bg-[#A9DF43]" />
                        </div>

                        <p className="mb-[16px] text-[17px] text-[#48514A]">
                            telah berhasil menyelesaikan seluruh materi dan evaluasi pada kelas
                        </p>

                        <div
                            className="max-w-[810px] break-words font-bold leading-[1.2] text-[#182218]"
                            style={{
                                fontFamily: "var(--font-playfair, 'Playfair Display', Georgia, serif)",
                                fontSize: `${courseFontSize}px`,
                            }}
                        >
                            {courseName}
                        </div>
                    </div>

                    <div className="mb-1 flex w-full flex-col items-stretch">
                        <div className="mb-[26px] h-[1px] w-full bg-[#B6BFB8]" />

                        <div className="flex items-end justify-between px-[12px]">
                            <div className="flex flex-col gap-[16px] text-left">
                                <div className="flex flex-col gap-[4px]">
                                    <span className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#182218]">
                                        Tanggal terbit
                                    </span>
                                    <span className="text-[18px] font-semibold leading-[1.2] text-[#182218]">
                                        {issueDate}
                                    </span>
                                </div>
                                <div className="flex flex-col gap-[4px]">
                                    <span className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#182218]">
                                        Kode sertifikat
                                    </span>
                                    <span className="text-[15px] font-medium leading-[1.2] tracking-[0.02em] text-[#182218] tabular-nums">
                                        {certificateCode}
                                    </span>
                                </div>
                            </div>

                            <div className="flex items-end gap-[28px] pr-[44px]">
                                <div className="flex min-w-[210px] flex-col items-start text-left">
                                    <div className="mb-[6px] flex h-[44px] items-end">
                                        {safeSignatureUrl && (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={safeSignatureUrl}
                                                alt={`Tanda tangan ${signerName}`}
                                                className="max-h-[44px] max-w-[180px] object-contain"
                                            />
                                        )}
                                    </div>
                                    <div className="mb-[8px] h-[1px] w-[212px] bg-[#182218]" />
                                    <span className="text-[16.5px] font-bold leading-[1.2] text-[#182218]">
                                        {signerName}
                                    </span>
                                    <span className="mt-[2px] text-[12.5px] text-[#555E57]">
                                        {signerTitle}
                                    </span>
                                </div>

                                <svg
                                    className="mb-[-4px] h-[86px] w-[86px] shrink-0"
                                    viewBox="0 0 100 100"
                                    xmlns="http://www.w3.org/2000/svg"
                                    aria-label="Terverifikasi"
                                >
                                    <defs>
                                        <linearGradient
                                            id={sealGradientId}
                                            x1="0%"
                                            y1="0%"
                                            x2="100%"
                                            y2="100%"
                                        >
                                            <stop offset="0%" stopColor="#F5DF77" />
                                            <stop offset="55%" stopColor="#D7B442" />
                                            <stop offset="100%" stopColor="#B9932B" />
                                        </linearGradient>
                                    </defs>
                                    <polygon
                                        points={sealPoints}
                                        fill={`url(#${sealGradientId})`}
                                        stroke="#7E661C"
                                        strokeWidth="1.3"
                                        strokeLinejoin="round"
                                    />
                                    <circle
                                        cx="50"
                                        cy="50"
                                        r="35"
                                        fill="none"
                                        stroke="#8C7220"
                                        strokeWidth="1"
                                    />
                                    <circle
                                        cx="50"
                                        cy="50"
                                        r="24"
                                        fill="#BFE65A"
                                        stroke="#182218"
                                        strokeWidth="1.6"
                                    />
                                    <path
                                        d="M39.5 50.5 L46.5 57.5 L61 42.5"
                                        fill="none"
                                        stroke="#182218"
                                        strokeWidth="4"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                </svg>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}