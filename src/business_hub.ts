import { invoke } from "@tauri-apps/api/core";
import { escapeHtml } from "./i18n";
import type {
  AccountKey,
  AccountRecord,
  DirectUploadAttachment,
  GroupMemberRole,
  GroupSharedSkill,
  GroupWorkflowMode,
  ManagerSnapshot,
} from "./types";

export type HubTabId = "setup" | "flows" | "affiliate" | "listing" | "autopost";
export type AgentPoolRole = "muse_video" | "muse_text" | "google_pro" | "publisher";
export type ListingCategory = "digital" | "music" | "shopee";
export type HubFlowExecutionMode = "staged" | "a2a_relay" | "parallel";

export interface CustomFlowStep {
  pool: "google_pro" | "muse_text" | "muse_video";
  instruction: string;
}

export interface CustomBusinessFlow {
  id: string;
  name: string;
  inputLabel: string;
  mode: HubFlowExecutionMode;
  steps: CustomFlowStep[];
  targetNote: string;
}

export interface HubGroupPipelineStage {
  label: string;
  pool: string;
  member: AccountKey;
  memberAlias: string;
  instruction: string;
  approved: boolean;
  approvedMsgId?: string;
}

export interface HubGroupPipeline {
  groupId: string;
  flowName: string;
  kind: "flow" | "affiliate" | "listing" | "team";
  currentStageIdx: number;
  stages: HubGroupPipelineStage[];
  userInput: string;
  styleNote?: string;
  createdAtMs: number;
}

export interface AffiliateCampaignItem {
  id: string;
  product: string;
  platform: string;
  hookStyle: string;
  variations: number;
  promoNotes: string;
  createdAt: string;
  groupId: string | null;
}

export interface BatchListingItem {
  id: string;
  category: ListingCategory;
  title: string;
  marketplace: string;
  price: string;
  assetLink: string;
  seoDesc: string;
  status: "draft" | "dispatched" | "published";
}

export interface AutoPostQueueItem {
  id: string;
  title: string;
  caption: string;
  hashtags: string;
  scheduleNote: string;
  channels: string[];
  status: "queued" | "posted";
}

interface PersistedHubState {
  activeTab: HubTabId;
  roleOverrides: Record<string, AgentPoolRole>;
  flows: CustomBusinessFlow[];
  affiliates: AffiliateCampaignItem[];
  listings: BatchListingItem[];
  posts: AutoPostQueueItem[];
  pipelines?: Record<string, HubGroupPipeline>;
  approvedMsgIds?: Record<string, boolean>;
}

export interface BusinessHubBridge {
  getSnapshot: () => ManagerSnapshot | null;
  applySnapshot: (next: ManagerSnapshot) => void;
  rerender: () => void;
  closeHubAndFocusGroup: (groupId: string) => Promise<void>;
  closeHubAndFocusAccount: (providerId: string, uuid: string) => Promise<void>;
}

const HUB_STORAGE_KEY = "maam_business_hub_v1";

const FREE_CHANNEL_PRESETS: Array<{
  key: string;
  name: string;
  shortName: string;
  entryUrl: string;
  allowedHosts: string[];
  desc: string;
}> = [
  {
    key: "gemini",
    name: "Google AI Pro (Gemini)",
    shortName: "GooglePro",
    entryUrl: "https://gemini.google.com/app",
    allowedHosts: ["gemini.google.com", "accounts.google.com", "drive.google.com"],
    desc: "5 akun Google AI Pro untuk bedah screenshot, desain mockup, riset produk digital & Drive 10 TB",
  },
  {
    key: "ytstudio",
    name: "YouTube Studio (Auto-Post Gratis)",
    shortName: "YTStudio",
    entryUrl: "https://studio.youtube.com",
    allowedHosts: ["studio.youtube.com", "www.youtube.com", "youtube.com", "accounts.google.com"],
    desc: "Jadwalkan video YouTube panjang & Shorts gratis tanpa API berbayar",
  },
  {
    key: "metabiz",
    name: "Meta Business Suite (FB & IG Gratis)",
    shortName: "FB-IG",
    entryUrl: "https://business.facebook.com/latest/home",
    allowedHosts: ["business.facebook.com", "www.facebook.com", "facebook.com", "www.instagram.com"],
    desc: "Jadwalkan Reels & Feed Facebook + Instagram sekaligus secara resmi & gratis",
  },
  {
    key: "tiktokstudio",
    name: "TikTok Studio (Upload & Affiliate)",
    shortName: "TikTok",
    entryUrl: "https://www.tiktok.com/tiktokstudio/upload",
    allowedHosts: ["www.tiktok.com", "tiktok.com", "seller-id.tiktok.com"],
    desc: "Jadwalkan video TikTok & tautkan Keranjang Kuning gratis via WebView terisolasi",
  },
  {
    key: "shopeeseller",
    name: "Shopee Seller & Video",
    shortName: "Shopee",
    entryUrl: "https://seller.shopee.co.id",
    allowedHosts: ["seller.shopee.co.id", "shopee.co.id", "accounts.shopee.co.id"],
    desc: "Mass Upload listing (.CSV/.XLSX) & upload Shopee Video Keranjang Oranye",
  },
  {
    key: "digitalmarket",
    name: "Lynk.id & Gumroad (Produk Digital)",
    shortName: "Digital",
    entryUrl: "https://lynk.id/admin",
    allowedHosts: ["lynk.id", "app.gumroad.com", "gumroad.com"],
    desc: "Etalase gratis jualan template, e-book, & prompt pack dengan link Google Drive",
  },
  {
    key: "musicmarket",
    name: "BeatStars & SoundOn (Jualan Lagu)",
    shortName: "Musik",
    entryUrl: "https://studio.beatstars.com",
    allowedHosts: ["studio.beatstars.com", "www.beatstars.com", "www.soundon.global", "routenote.com"],
    desc: "Distribusi royalti streaming gratis (SoundOn/RouteNote) & jual lisensi beat (BeatStars)",
  },
];

const DEFAULT_FLOWS: CustomBusinessFlow[] = [
  {
    id: "flow-shopee-ss",
    name: "Optimasi Produk Baru Shopee (Dari Screenshot Kompetitor)",
    inputLabel: "Deskripsi / Hasil Tangkapan Etalase Kompetitor",
    mode: "staged",
    targetNote: "Seller Centre Shopee (Desain Baru + 3 Mockup + Video 6 dtk + Judul SEO)",
    steps: [
      {
        pool: "google_pro",
        instruction:
          "Bedah produk kompetitor berikut: {input}. Identifikasi kelemahan visual/penawaran kompetitor, lalu buat spesifikasi desain baru yang lebih unggul + 3 prompt gambar mockup rasio 1:1.",
      },
      {
        pool: "muse_text",
        instruction:
          "Berdasarkan konsep desain yang sudah di-ACC sebelumnya, buatkan: (1) Judul Produk Shopee SEO High-CTR maks 120 karakter penuh kata kunci lokal, (2) Deskripsi terstruktur anti-komplain (Keunggulan, Spesifikasi, Isi Paket, Catatan Order), dan (3) Teks singkat untuk 3 slide foto sampul.",
      },
      {
        pool: "muse_video",
        instruction:
          "Generate video produk showcase berdurasi 6 detik yang halus & bersih untuk sampul produk Shopee dan Shopee Video berdasarkan konsep & naskah yang sudah di-ACC di atas.",
      },
    ],
  },
  {
    id: "flow-affiliate-video",
    name: "Affiliate Video Project (Shopee Video & TikTok Keranjang)",
    inputLabel: "Nama Produk Affiliate & Keunggulan / Promo",
    mode: "staged",
    targetNote: "Shopee Video, TikTok Affiliate, FB Reels & IG Reels",
    steps: [
      {
        pool: "muse_text",
        instruction:
          "Buat 3 variasi naskah video affiliate 15 detik (Gaya Problem-Solution, Unboxing Jujur, & Racun Aesthetic) lengkap dengan teks hook 3 detik pertama, subtitle singkat, dan caption + hashtag untuk produk: {input}.",
      },
      {
        pool: "muse_video",
        instruction:
          "Generate klip visual B-roll vertikal 9:16 yang menarik perhatian di 3 detik pertama sesuai naskah affiliate & referensi foto yang sudah di-ACC di atas.",
      },
    ],
  },
  {
    id: "flow-youtube-music",
    name: "Konten Video YouTube + Jualan Lagu & Beatpack",
    inputLabel: "Genre, Mood & Tema Lagu / Visualizer",
    mode: "staged",
    targetNote: "YouTube Studio + SoundOn/RouteNote/BeatStars Gratis",
    steps: [
      {
        pool: "muse_text",
        instruction:
          "Susun konsep rilis musik & YouTube untuk tema: {input}. Tulis: (1) Lirik/struktur aransemen + BPM & Key, (2) Judul & Deskripsi SEO YouTube ber-timestamp, dan (3) Deskripsi lisensi komersial BeatStars/Bandcamp.",
      },
      {
        pool: "google_pro",
        instruction:
          "Buat konsep sampul album 3000x3000px & storyboard loop visual untuk video YouTube berdasarkan metadata lagu yang sudah di-ACC sebelumnya.",
      },
      {
        pool: "muse_video",
        instruction:
          "Generate video loop visual atmosferik berkualitas tinggi yang mulus di-loop menggunakan FFmpeg untuk video musik YouTube sesuai konsep yang sudah di-ACC.",
      },
    ],
  },
  {
    id: "flow-digital-product",
    name: "Pabrik Produk Digital (Template / E-Book / Prompt Pack)",
    inputLabel: "Ide Produk Digital & Target Pembeli",
    mode: "staged",
    targetNote: "Google Drive 10 TB + Lynk.id / Gumroad / Shopee Non-Fisik",
    steps: [
      {
        pool: "google_pro",
        instruction:
          "Susun isi lengkap produk digital siap jual untuk topik: {input}. Buat kerangka bab/modul, isi materi praktis siap pakai, dan konsep mockup cover 3D bundle.",
      },
      {
        pool: "muse_text",
        instruction:
          "Tulis copywriting halaman penjualan konversi tinggi untuk Lynk.id, Gumroad, dan Shopee Non-Fisik berdasarkan materi yang sudah di-ACC, lengkap dengan 5 poin manfaat utama, FAQ, dan teks promosi sosmed.",
      },
    ],
  },
];

function loadPersistedState(): PersistedHubState {
  try {
    const raw = localStorage.getItem(HUB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedHubState>;
      return {
        activeTab: parsed.activeTab || "setup",
        roleOverrides: parsed.roleOverrides || {},
        flows: Array.isArray(parsed.flows) && parsed.flows.length > 0 ? parsed.flows : DEFAULT_FLOWS,
        affiliates: Array.isArray(parsed.affiliates) ? parsed.affiliates : [],
        listings: Array.isArray(parsed.listings) ? parsed.listings : [
          {
            id: "LST-101",
            category: "digital",
            title: "50 Template Bingkai Thumbnail Shopee & Hook Affiliate",
            marketplace: "Lynk.id + Gumroad",
            price: "49000",
            assetLink: "https://drive.google.com/drive/folders/contoh-bundle-digital",
            seoDesc: "Paket 50 template siap pakai untuk menaikkan CTR toko & video affiliate.",
            status: "draft",
          },
          {
            id: "LST-102",
            category: "music",
            title: "Senja di Malioboro — Chill Acoustic Beatpack (10 WAV 24-bit)",
            marketplace: "BeatStars + SoundOn Gratis",
            price: "149000",
            assetLink: "https://drive.google.com/drive/folders/contoh-master-wav",
            seoDesc: "84 BPM • Key Am • Bebas klaim untuk BGM cafe, vlog, & lisensi komersial.",
            status: "draft",
          },
          {
            id: "LST-103",
            category: "shopee",
            title: "Stiker Label Bumbu Dapur Waterproof Minimalis Jepang Isi 112 Pcs",
            marketplace: "Shopee Seller Centre",
            price: "24500",
            assetLink: "Folder Lokal: /Produk/Stiker-Jepang",
            seoDesc: "Bahan Vinyl anti air & minyak, sudah kiss-cut tinggal tempel + bonus 12 nama custom.",
            status: "draft",
          },
        ],
        posts: Array.isArray(parsed.posts) ? parsed.posts : [
          {
            id: "PST-201",
            title: "Video Affiliate Vacuum Portable — Variasi #1 (9:16)",
            caption: "Debu halus di kasur kelihatan bersih padahal pas disedot pakai ini langsung penuh! Cek promo gratis ongkirnya sebelum habis.",
            hashtags: "#racunshopee #tiktokaffiliate #alatrumahtangga #beresrumah",
            scheduleNote: "Hari ini • 19:30 WIB",
            channels: ["TikTok", "Shopee", "FB-IG", "YTStudio"],
            status: "queued",
          },
        ],
        pipelines: parsed.pipelines && typeof parsed.pipelines === "object" ? parsed.pipelines : {},
        approvedMsgIds:
          parsed.approvedMsgIds && typeof parsed.approvedMsgIds === "object"
            ? parsed.approvedMsgIds
            : {},
      };
    }
  } catch {
    // fallback below
  }
  return {
    activeTab: "setup",
    roleOverrides: {},
    flows: JSON.parse(JSON.stringify(DEFAULT_FLOWS)) as CustomBusinessFlow[],
    affiliates: [],
    listings: [],
    posts: [],
    pipelines: {},
    approvedMsgIds: {},
  };
}

let hubState: PersistedHubState = loadPersistedState();
let hubNotice = "";
let hubBusy = false;
let flowRunModalFlowId: string | null = null;
let flowRunInputDraft = "";
let flowRunStyleNoteDraft = "";
let flowRunAttachments: DirectUploadAttachment[] = [];
let builderVisible = false;
let builderNameDraft = "";
let builderInputDraft = "Topik / Link Produk / Screenshot";
let builderModeDraft: HubFlowExecutionMode = "staged";
let builderTargetDraft = "Posting Sosmed & Marketplace Gratis";
let builderStepsDraft: CustomFlowStep[] = [
  { pool: "google_pro", instruction: "Analisis input berikut dan buat konsep utamanya: {input}" },
  { pool: "muse_text", instruction: "Buatkan naskah, judul SEO, dan deskripsi lengkap berdasarkan konsep yang sudah di-ACC." },
  { pool: "muse_video", instruction: "Generate klip video pendek 9:16 berdasarkan konsep & naskah yang sudah di-ACC." },
];

let affProductDraft = "";
let affPlatformDraft = "Shopee Video + TikTok Affiliate";
let affHookDraft = "Masalah Harian -> Solusi Cepat -> CTA Keranjang";
let affVariationsDraft = 3;
let affNotesDraft = "";
let affExecModeDraft: "staged" | "parallel" = "staged";
let affAttachments: DirectUploadAttachment[] = [];

let listCategoryDraft: ListingCategory = "digital";
let listBatchTextDraft = "";
let listMarketDraft = "Lynk.id + Gumroad Gratis";
let listPriceDraft = "49000";
let listDriveDraft = "";
let listExecModeDraft: "staged" | "parallel" = "staged";
let uploadedCompetitorImages: DirectUploadAttachment[] = [];

let postTitleDraft = "";
let postCaptionDraft = "";
let postHashtagsDraft = "#fyp #rekomendasi #produkviral";
let postScheduleDraft = "Hari ini • 19:30 WIB (Prime Time)";
let postChannelsDraft: Record<string, boolean> = {
  YTStudio: true,
  "FB-IG": true,
  TikTok: true,
  Shopee: true,
};

function saveHubState(): void {
  try {
    localStorage.setItem(HUB_STORAGE_KEY, JSON.stringify(hubState));
  } catch {
    // ignore quota errors
  }
}

export function getGroupPipeline(groupId: string): HubGroupPipeline | null {
  return (hubState.pipelines && hubState.pipelines[groupId]) || null;
}

export function saveGroupPipeline(pipeline: HubGroupPipeline): void {
  if (!hubState.pipelines) hubState.pipelines = {};
  hubState.pipelines[pipeline.groupId] = pipeline;
  saveHubState();
}

export function clearGroupPipeline(groupId: string): void {
  if (hubState.pipelines && hubState.pipelines[groupId]) {
    delete hubState.pipelines[groupId];
    saveHubState();
  }
}

export function isMessageApproved(msgId: string): boolean {
  return Boolean(hubState.approvedMsgIds && hubState.approvedMsgIds[msgId]);
}

export function markMessageApproved(
  msgId: string,
  groupId?: string,
  stageIdx?: number
): void {
  if (!hubState.approvedMsgIds) hubState.approvedMsgIds = {};
  hubState.approvedMsgIds[msgId] = true;
  if (groupId && hubState.pipelines && hubState.pipelines[groupId]) {
    const pipe = hubState.pipelines[groupId];
    const targetIdx =
      typeof stageIdx === "number" && stageIdx >= 0 && stageIdx < pipe.stages.length
        ? stageIdx
        : pipe.currentStageIdx;
    if (pipe.stages[targetIdx]) {
      pipe.stages[targetIdx].approved = true;
      pipe.stages[targetIdx].approvedMsgId = msgId;
      if (targetIdx + 1 < pipe.stages.length) {
        pipe.currentStageIdx = targetIdx + 1;
      }
    }
  }
  saveHubState();
}

export function addContentToAutoPostQueue(
  title: string,
  caption: string,
  hashtags = "#fyp #rekomendasi #konten"
): void {
  hubState.posts.unshift({
    id: "PST-" + Date.now(),
    title: title.slice(0, 110) || "Konten Siap Posting (ACC)",
    caption: caption.slice(0, 1200),
    hashtags,
    scheduleNote: "Siap Jadwal • Dari Hasil ACC",
    channels: ["TikTok", "Shopee", "FB-IG", "YTStudio"],
    status: "queued",
  });
  hubState.activeTab = "autopost";
  saveHubState();
}

export function setHubActiveTab(tab: HubTabId): void {
  hubState.activeTab = tab;
  saveHubState();
}

function accountKeyStr(acc: AccountKey): string {
  return `${acc.providerId}:${acc.uuid}`;
}

export function inferAccountPoolRole(
  snapshot: ManagerSnapshot,
  acc: AccountRecord,
  museIndex: number
): AgentPoolRole {
  const key = accountKeyStr(acc);
  const saved = hubState.roleOverrides[key];
  if (saved) return saved;

  const prov = snapshot.providers.find((p) => p.id === acc.providerId);
  const url = ((prov && prov.entryUrl) || "").toLowerCase();
  const name = ((prov && prov.name) || "").toLowerCase();

  if (url.indexOf("gemini.google.com") >= 0 || name.indexOf("google") >= 0 || name.indexOf("gemini") >= 0) {
    return "google_pro";
  }
  if (
    url.indexOf("studio.youtube.com") >= 0 ||
    url.indexOf("business.facebook.com") >= 0 ||
    url.indexOf("tiktok.com") >= 0 ||
    url.indexOf("shopee") >= 0 ||
    url.indexOf("lynk.id") >= 0 ||
    url.indexOf("gumroad") >= 0 ||
    url.indexOf("beatstars") >= 0 ||
    url.indexOf("soundon") >= 0
  ) {
    return "publisher";
  }
  if (acc.providerId === "muse") {
    return museIndex < 5 ? "muse_video" : "muse_text";
  }
  return "muse_text";
}

function getSortedPoolAccounts(
  snapshot: ManagerSnapshot,
  pool: "google_pro" | "muse_text" | "muse_video"
): AccountRecord[] {
  let museCounter = 0;
  const matched: AccountRecord[] = [];
  for (let i = 0; i < snapshot.accounts.length; i++) {
    const acc = snapshot.accounts[i];
    const mIdx = acc.providerId === "muse" ? museCounter++ : 99;
    const role = inferAccountPoolRole(snapshot, acc, mIdx);
    if (role === pool && acc.authState !== "logged_out") {
      matched.push(acc);
    }
  }
  // Fallback: if user hasn't added Google Pro yet, allow muse_text/any logged-in AI account to cover
  if (matched.length === 0) {
    for (let i = 0; i < snapshot.accounts.length; i++) {
      const acc = snapshot.accounts[i];
      const role = inferAccountPoolRole(snapshot, acc, i);
      if (role !== "publisher" && acc.authState !== "logged_out") {
        matched.push(acc);
      }
    }
  }
  matched.sort((a, b) => {
    const qa = typeof a.quotaPercent === "number" ? 100 - a.quotaPercent : 50;
    const qb = typeof b.quotaPercent === "number" ? 100 - b.quotaPercent : 50;
    return qb - qa;
  });
  return matched;
}

function poolLabel(pool: "google_pro" | "muse_text" | "muse_video"): string {
  if (pool === "google_pro") return "Google AI Pro (Vision/Riset/Desain)";
  if (pool === "muse_video") return "Muse Meta Video (Render Video)";
  return "Muse Meta Non-Video (Script/SEO/Listing)";
}

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 200);
}

async function copyClipboardSafe(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }
}

function readUploadedFiles(
  files: FileList | null,
  existing: DirectUploadAttachment[]
): Promise<DirectUploadAttachment[]> {
  return new Promise((resolve) => {
    const out = existing.slice(0, 3);
    if (!files || files.length === 0) {
      resolve(out);
      return;
    }
    const list: File[] = [];
    for (let i = 0; i < files.length && out.length + list.length < 3; i++) {
      const f = files[i];
      if (f && f.size <= 10 * 1024 * 1024) list.push(f);
    }
    if (list.length === 0) {
      resolve(out);
      return;
    }
    let done = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || "");
        const comma = res.indexOf(",");
        const b64 = comma >= 0 ? res.slice(comma + 1) : res;
        out.push({
          name: f.name,
          mimeType: f.type || "image/png",
          dataBase64: b64,
          size: f.size,
        });
        done++;
        if (done === list.length) resolve(out);
      };
      reader.onerror = () => {
        done++;
        if (done === list.length) resolve(out);
      };
      reader.readAsDataURL(f);
    }
  });
}

function renderAttachmentThumbsHtml(
  items: DirectUploadAttachment[],
  delAttr: string
): string {
  if (items.length === 0) return "";
  return `
    <div class="bh-ref-thumbs">
      ${items
        .map((it, idx) => {
          const isImg = (it.mimeType || "").toLowerCase().indexOf("image/") === 0;
          const preview = isImg
            ? `<img class="bh-ref-thumb-img" src="data:${escapeHtml(it.mimeType)};base64,${escapeHtml(it.dataBase64)}" alt="${escapeHtml(it.name)}" />`
            : `<span class="bh-ref-thumb-file">📎</span>`;
          return `
            <div class="bh-ref-thumb-item">
              ${preview}
              <span class="bh-ref-thumb-name" title="${escapeHtml(it.name)}">${escapeHtml(it.name)}</span>
              <button class="bh-ref-thumb-del" type="button" ${delAttr}="${idx}" title="Hapus lampiran">✕</button>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

async function dispatchRealGroupWorkflow(
  bridge: BusinessHubBridge,
  groupName: string,
  mode: GroupWorkflowMode,
  members: AccountKey[],
  roles: GroupMemberRole[],
  sharedContext: string,
  promptContent: string,
  options?: {
    initialTargets?: AccountKey[];
    attachments?: DirectUploadAttachment[];
    pipeline?: Omit<HubGroupPipeline, "groupId"> | null;
  }
): Promise<string | null> {
  const snap0 = bridge.getSnapshot();
  if (!snap0) return null;
  if (members.length === 0) {
    hubNotice = "Belum ada akun AI yang login. Tambahkan & login minimal 1 akun Muse atau Google AI Pro terlebih dahulu.";
    bridge.rerender();
    return null;
  }

  let snap = snap0;
  let existing = snap.groupChats.find((g) => g.name === groupName);
  if (existing) {
    snap = await invoke<ManagerSnapshot>("update_group_chat", {
      groupId: existing.id,
      name: groupName,
      members,
    });
  } else {
    snap = await invoke<ManagerSnapshot>("create_group_chat", {
      name: groupName,
      members,
    });
    existing = snap.groupChats.find((g) => g.name === groupName) || snap.groupChats[snap.groupChats.length - 1];
  }
  bridge.applySnapshot(snap);
  if (!existing) return null;

  const groupId = existing.id;
  const maxHops = Math.min(6, Math.max(2, members.length));
  snap = await invoke<ManagerSnapshot>("update_group_workflow", {
    groupId,
    workflowMode: mode,
    maxRelayHops: maxHops,
  });

  const defaultSkills: GroupSharedSkill[] = [
    {
      id: "skill-structured-handoff",
      name: "Format Produksi & Revisi Bersih",
      description: "Pastikan setiap tahap memberi hasil siap preview, mudah direvisi, dan siap dipakai tahap berikutnya",
      content:
        "Tulis hasil secara padat, jelas, berbahasa Indonesia natural, dan langsung siap dipakai komersial tanpa basa-basi pembuka. Jika user menyertakan foto referensi atau catatan revisi, ikuti dengan presisi.",
      enabled: true,
    },
  ];

  snap = await invoke<ManagerSnapshot>("update_group_knowledge", {
    groupId,
    sharedContext,
    sharedSkills: defaultSkills,
    memberRoles: roles,
  });
  bridge.applySnapshot(snap);

  if (options && options.pipeline) {
    saveGroupPipeline({
      groupId,
      ...options.pipeline,
    });
  } else if (options && options.pipeline === null) {
    clearGroupPipeline(groupId);
  }

  const dispatchTargets =
    options && options.initialTargets && options.initialTargets.length > 0
      ? options.initialTargets
      : mode === "a2a_relay"
        ? [members[0]]
        : members;

  // Switch focus to group chat & dispatch live message
  await bridge.closeHubAndFocusGroup(groupId);
  const afterSend = await invoke<ManagerSnapshot>("send_group_message", {
    groupId,
    content: promptContent,
    targetMembers: dispatchTargets,
    autoChannels: null,
    attachments:
      options && options.attachments && options.attachments.length > 0
        ? options.attachments
        : null,
  });
  bridge.applySnapshot(afterSend);
  return groupId;
}

export function renderBusinessHubModal(state: ManagerSnapshot, overlayClass: string): string {
  let museIdx = 0;
  let countMuseVid = 0;
  let countMuseTxt = 0;
  let countGooglePro = 0;
  let countPublisher = 0;

  for (let i = 0; i < state.accounts.length; i++) {
    const acc = state.accounts[i];
    const mIdx = acc.providerId === "muse" ? museIdx++ : 99;
    const r = inferAccountPoolRole(state, acc, mIdx);
    if (r === "muse_video") countMuseVid++;
    else if (r === "muse_text") countMuseTxt++;
    else if (r === "google_pro") countGooglePro++;
    else if (r === "publisher") countPublisher++;
  }

  const isLowRamActive =
    Boolean(state.settings.enableProtocolTransport !== false) &&
    Boolean(state.settings.isolateSameProxyKeepAlive) &&
    Number(state.settings.silentSyncIntervalMins ?? 15) === 0;
  const isChromiumModeActive =
    typeof state.settings.useChromiumBrowser === "boolean"
      ? state.settings.useChromiumBrowser
      : Boolean(state.legacyWebkit);
  const detectedBrowserLabel = state.detectedChromiumBrowser || "Chrome / Brave";

  let bodyHtml = "";

  /* ==================== TAB 1: SETUP GRATIS & 15 AKUN ==================== */
  if (hubState.activeTab === "setup") {
    let rowMuseIdx = 0;
    const accountRowsHtml =
      state.accounts.length === 0
        ? `<div class="modal-hint">Belum ada akun terdaftar. Klik tombol "Pasang Semua Kanal Gratis" di atas lalu tambahkan 10 akun Muse &amp; 5 akun Google AI Pro Anda.</div>`
        : `<table class="dash-table">
            <thead>
              <tr>
                <th>Platform &amp; Nama Akun</th>
                <th>Status &amp; Sisa Kuota</th>
                <th>Peran di Hub Bisnis (Klik untuk Ubah)</th>
                <th>Browser Terisolasi</th>
              </tr>
            </thead>
            <tbody>
              ${state.accounts
                .map((acc) => {
                  const prov = state.providers.find((p) => p.id === acc.providerId);
                  const mIdx = acc.providerId === "muse" ? rowMuseIdx++ : 99;
                  const role = inferAccountPoolRole(state, acc, mIdx);
                  const key = accountKeyStr(acc);
                  return `
                    <tr>
                      <td>
                        <div class="dash-acc-cell">
                          <span class="wx-brand-tag">${escapeHtml(prov ? prov.shortName : acc.providerId)}</span>
                          <span>${escapeHtml(acc.alias || "Akun")}</span>
                        </div>
                      </td>
                      <td>
                        <span class="dash-status-pill ${acc.authState === "logged_out" ? "err" : "ok"}">
                          ${acc.authState === "logged_out" ? "Belum Login" : "Siap"}
                        </span>
                        <span class="bh-muted-inline">${escapeHtml(acc.quotaText || (acc.lightweightChat ? "Protokol Ringan ⚡" : isChromiumModeActive ? "🌐 Chrome/Brave" : "WebView Terisolasi"))}</span>
                      </td>
                      <td>
                        <select class="bh-select-compact" data-bh-role-key="${escapeHtml(key)}">
                          <option value="muse_video" ${role === "muse_video" ? "selected" : ""}>Muse Video (Bisa Generate Video)</option>
                          <option value="muse_text" ${role === "muse_text" ? "selected" : ""}>Muse Non-Video (Script, SEO &amp; Listing)</option>
                          <option value="google_pro" ${role === "google_pro" ? "selected" : ""}>Google AI Pro (Vision Screenshot, Desain &amp; Drive 2TB)</option>
                          <option value="publisher" ${role === "publisher" ? "selected" : ""}>Kanal Posting / Toko (YT, FB/IG, TikTok, Shopee)</option>
                        </select>
                      </td>
                      <td>
                        <button
                          class="btn"
                          data-bh-open-chromium-provider="${escapeHtml(acc.providerId)}"
                          data-bh-open-chromium-uuid="${escapeHtml(acc.uuid)}"
                          type="button"
                          title="Buka akun ini di ${escapeHtml(detectedBrowserLabel)} terisolasi lengkap dengan Proxy &amp; Timezone akun"
                          ${hubBusy ? "disabled" : ""}
                        >
                          🌐 Buka
                        </button>
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>`;

    const presetsHtml = FREE_CHANNEL_PRESETS.map((p) => {
      const exists = (state.customProviders || []).some(
        (cp) => cp.entryUrl.toLowerCase().indexOf(p.entryUrl.replace("https://", "").split("/")[0]) >= 0
      );
      return `
        <div class="bh-preset-card">
          <div class="bh-preset-head">
            <strong>${escapeHtml(p.name)}</strong>
            <span class="dash-status-pill ${exists ? "ok" : "warn"}">${exists ? "Terpasang" : "Belum Ada"}</span>
          </div>
          <p class="bh-subtext">${escapeHtml(p.desc)}</p>
        </div>
      `;
    }).join("");

    bodyHtml = `
      <div class="bh-grid-2">
        <div class="bh-panel">
          <div class="bh-panel-head">
            <div>
              <div class="bh-panel-title">1. Optimasi MacBook Pro 2013 + Browser Chrome / Brave Terisolasi</div>
              <p class="bh-subtext">Mengaktifkan protokol ringan ⚡ untuk Muse + mengganti WebView Safari 14 semua akun dengan <strong>${escapeHtml(detectedBrowserLabel)} Terisolasi</strong> (Proxy/VPN &amp; Timezone ikut per akun!).</p>
            </div>
            <span class="dash-status-pill ${isLowRamActive && isChromiumModeActive ? "ok" : "warn"}">${isChromiumModeActive ? "🌐 Chrome/Brave Aktif" : "WebView Bawaan"}</span>
          </div>
          <div class="bh-btn-row">
            <button id="bh-enable-lowram-btn" class="btn primary" type="button" ${hubBusy ? "disabled" : ""}>
              Aktifkan Mode Hemat RAM + Chrome/Brave (1-Klik)
            </button>
            <button id="bh-toggle-chromium-btn" class="btn" type="button" ${hubBusy ? "disabled" : ""}>
              ${isChromiumModeActive ? "Matikan Mode Chrome/Brave" : "🌐 Aktifkan Chrome/Brave Semua Akun"}
            </button>
          </div>
        </div>

        <div class="bh-panel">
          <div class="bh-panel-head">
            <div>
              <div class="bh-panel-title">2. Pasang Semua Kanal AI, Sosmed &amp; Toko (100% Gratis)</div>
              <p class="bh-subtext">Menambahkan Google AI Pro (dengan adaptor A2A Gemini otomatis), YouTube Studio, Meta Business (FB/IG), TikTok Studio, Shopee, Lynk.id &amp; BeatStars.</p>
            </div>
          </div>
          <button id="bh-install-presets-btn" class="btn primary" type="button" ${hubBusy ? "disabled" : ""}>
            + Pasang Semua Kanal Web Gratis (Tanpa API Berbayar)
          </button>
        </div>
      </div>

      <div class="bh-preset-grid">${presetsHtml}</div>

      <div class="bh-panel">
        <div class="bh-panel-title">3. Pembagian Peran Akun Anda (5 Muse Video • 5 Muse Teks • 5 Google Pro • Kanal Posting)</div>
        <p class="bh-subtext">Tandai akun Muse mana yang mendukung Generate Video dan mana yang Non-Video agar Estafet A2A tidak salah kirim tugas video.</p>
        <div class="dash-table-wrap">${accountRowsHtml}</div>
      </div>
    `;
  }

  /* ==================== TAB 2: MANUAL BUSINESS FLOW BUILDER ==================== */
  if (hubState.activeTab === "flows") {
    const stepsHtml = builderStepsDraft
      .map(
        (st, idx) => `
        <div class="bh-step-row">
          <span class="wx-brand-tag">Tahap ${idx + 1}</span>
          <select class="bh-select-compact" data-bh-step-pool="${idx}">
            <option value="google_pro" ${st.pool === "google_pro" ? "selected" : ""}>Google AI Pro (Vision/Riset/Desain)</option>
            <option value="muse_text" ${st.pool === "muse_text" ? "selected" : ""}>Muse Non-Video (Script/SEO/Copy)</option>
            <option value="muse_video" ${st.pool === "muse_video" ? "selected" : ""}>Muse Video (Generate Klip Video)</option>
          </select>
          <input class="bh-input" type="text" data-bh-step-inst="${idx}" value="${escapeHtml(st.instruction)}" placeholder="Instruksi tahap ini (gunakan {input} untuk masukan awal)..." />
          ${
            builderStepsDraft.length > 1
              ? `<button class="mini-btn danger" type="button" data-bh-del-step="${idx}">Hapus</button>`
              : ""
          }
        </div>
      `
      )
      .join("");

    const activeRunFlow = flowRunModalFlowId
      ? hubState.flows.find((f) => f.id === flowRunModalFlowId) || null
      : null;

    const runBoxHtml = activeRunFlow
      ? `
        <div class="bh-panel bh-highlight-panel">
          <div class="bh-panel-head">
            <div>
              <div class="bh-panel-title">Jalankan Alur: ${escapeHtml(activeRunFlow.name)}</div>
              <p class="bh-subtext">
                ${
                  activeRunFlow.mode === "staged"
                    ? "Mode Fleksibel <strong>Bertahap + Preview &amp; ACC</strong>: Tahap 1 berjalan dulu agar Anda bisa <strong>Preview</strong>, <strong>Revisi + Foto Referensi</strong>, lalu klik <strong>✅ ACC &amp; Lanjut Tahap Berikutnya</strong>."
                    : "Aplikasi akan memilih akun dengan sisa kuota tertinggi dari masing-masing pool dan membuka Grup Produksi otomatis."
                }
              </p>
            </div>
            <button id="bh-cancel-run-flow" class="mini-btn" type="button">Batal</button>
          </div>
          <label class="bh-label">${escapeHtml(activeRunFlow.inputLabel)}</label>
          <textarea id="bh-flow-run-input" class="bh-textarea" rows="3" placeholder="Ketik topik, link produk, atau catatan kompetitor di sini...">${escapeHtml(flowRunInputDraft)}</textarea>

          <div class="bh-grid-2">
            <div>
              <label class="bh-label">Unggah Foto Produk / Referensi Visual (Opsional, maks 3 foto)</label>
              <input id="bh-flow-run-files" class="bh-input" type="file" accept="image/*,.pdf,.txt,.md" multiple />
            </div>
            <div>
              <label class="bh-label">Catatan Gaya / Referensi Hasil yang Diinginkan</label>
              <input id="bh-flow-run-style" class="bh-input" type="text" value="${escapeHtml(flowRunStyleNoteDraft)}" placeholder="Misal: tone hangat, clean minimalis, angle close-up, bahasa santai..." />
            </div>
          </div>
          ${renderAttachmentThumbsHtml(flowRunAttachments, "data-bh-del-flow-att")}

          <div class="bh-actions-end">
            <button id="bh-confirm-run-flow" class="btn primary" type="button" ${hubBusy ? "disabled" : ""}>
              ${
                activeRunFlow.mode === "staged"
                  ? "Mulai Tahap 1 (Preview & ACC Sebelum Lanjut) →"
                  : "Mulai Produksi di Akun AI Asli →"
              }
            </button>
          </div>
        </div>
      `
      : "";

    const flowsListHtml = hubState.flows
      .map(
        (fl) => `
        <div class="bh-panel">
          <div class="bh-panel-head">
            <div>
              <div class="bh-panel-title">${escapeHtml(fl.name)}</div>
              <div class="bh-subtext">Mode: <strong>${fl.mode === "staged" ? "Bertahap + Preview & ACC (Fleksibel)" : fl.mode === "a2a_relay" ? "Estafet A2A Otomatis" : "Paralel Multi-Agen"}</strong> • Target: ${escapeHtml(fl.targetNote)}</div>
            </div>
            <div class="dash-ops-cell">
              <button class="btn mini-test-btn primary" type="button" data-bh-run-flow="${escapeHtml(fl.id)}">Jalankan Alur →</button>
              <button class="mini-btn danger" type="button" data-bh-remove-flow="${escapeHtml(fl.id)}">Hapus</button>
            </div>
          </div>
          <div class="bh-chips-wrap">
            ${fl.steps
              .map(
                (s, idx) =>
                  `<span class="bh-step-chip">${idx + 1}. ${escapeHtml(poolLabel(s.pool).split(" (")[0])}</span>`
              )
              .join(" → ")}
          </div>
        </div>
      `
      )
      .join("");

    bodyHtml = `
      <div class="bh-toolbar-between">
        <div>
          <div class="bh-panel-title">Daftar Alur Bisnis Anda (Fleksibel: Preview → Revisi + Foto → ACC → Tahap Berikutnya)</div>
          <p class="bh-subtext">Semua alur kini mendukung unggah foto referensi, preview hasil dulu sebelum ACC, koreksi/revisi berulang, lalu lanjut ke agen tahap berikutnya.</p>
        </div>
        <button id="bh-toggle-builder-btn" class="btn primary" type="button">
          ${builderVisible ? "Tutup Form Alur Manual" : "+ Tambah Alur Bisnis Manual"}
        </button>
      </div>

      ${runBoxHtml}

      ${
        builderVisible
          ? `
        <div class="bh-panel">
          <div class="bh-panel-title">Perakit Alur Bisnis Manual Baru</div>
          <div class="bh-grid-2">
            <div>
              <label class="bh-label">Nama Alur Bisnis</label>
              <input id="bh-cf-name" class="bh-input" type="text" value="${escapeHtml(builderNameDraft)}" placeholder="Contoh: Konten Faceless FB Pro / Dropship Shopee" />
            </div>
            <div>
              <label class="bh-label">Label Input Saat Dijalankan</label>
              <input id="bh-cf-input-label" class="bh-input" type="text" value="${escapeHtml(builderInputDraft)}" />
            </div>
            <div>
              <label class="bh-label">Mode Eksekusi Antar-Agen</label>
              <select id="bh-cf-mode" class="bh-input">
                <option value="staged" ${builderModeDraft === "staged" ? "selected" : ""}>Bertahap + Preview &amp; ACC (Rekomendasi — Koreksi dulu sebelum lanjut)</option>
                <option value="a2a_relay" ${builderModeDraft === "a2a_relay" ? "selected" : ""}>Estafet A2A Otomatis (Tahap 1 -> Tahap 2 -> Tahap 3)</option>
                <option value="parallel" ${builderModeDraft === "parallel" ? "selected" : ""}>Paralel Serentak (Semua Agen Jalan Bersamaan)</option>
              </select>
            </div>
            <div>
              <label class="bh-label">Catatan Kanal Output Tujuan</label>
              <input id="bh-cf-target" class="bh-input" type="text" value="${escapeHtml(builderTargetDraft)}" />
            </div>
          </div>
          <div class="bh-toolbar-between">
            <span class="bh-label">Urutan Langkah Agen:</span>
            <button id="bh-add-step-btn" class="mini-btn" type="button">+ Tambah Tahap Agen</button>
          </div>
          <div class="bh-steps-list">${stepsHtml}</div>
          <div class="bh-actions-end">
            <button id="bh-save-flow-btn" class="btn primary" type="button">Simpan Alur Bisnis Baru</button>
          </div>
        </div>
      `
          : ""
      }

      <div class="bh-grid-2">${flowsListHtml}</div>
    `;
  }

  /* ==================== TAB 3: AFFILIATE PROJECT & VIDEO GENERATOR ==================== */
  if (hubState.activeTab === "affiliate") {
    const affListHtml =
      hubState.affiliates.length === 0
        ? `<div class="modal-hint">Belum ada kampanye affiliate. Isi form di kiri, lampirkan foto produk (opsional), lalu jalankan untuk Preview, Revisi &amp; ACC video Anda.</div>`
        : hubState.affiliates
            .map(
              (af) => `
            <div class="bh-list-item">
              <div>
                <div class="bh-item-title">${escapeHtml(af.product)} <span class="wx-brand-tag">${af.variations} Variasi Video</span></div>
                <div class="bh-subtext">Target: <strong>${escapeHtml(af.platform)}</strong> • Gaya: ${escapeHtml(af.hookStyle)}</div>
                <div class="bh-subtext">Dibuat: ${escapeHtml(af.createdAt)}</div>
              </div>
              <div class="dash-ops-cell">
                ${af.groupId ? `<button class="mini-btn" type="button" data-bh-open-group="${escapeHtml(af.groupId)}">👁️ Preview &amp; Revisi</button>` : ""}
                <button class="mini-btn" type="button" data-bh-aff-ffmpeg="${escapeHtml(af.id)}">Script FFmpeg (.sh)</button>
                <button class="btn mini-test-btn primary" type="button" data-bh-aff-to-post="${escapeHtml(af.id)}">Ke Auto-Post →</button>
              </div>
            </div>
          `
            )
            .join("");

    bodyHtml = `
      <div class="bh-grid-sidebar">
        <div class="bh-panel">
          <div class="bh-panel-title">Generator Video Affiliate + Foto Referensi &amp; Preview/ACC</div>
          <p class="bh-subtext">Unggah foto produk/referensi agar hasil video <strong>Muse Video</strong> sesuai ekspektasi. Preview hasil dulu, revisi bila perlu, lalu ACC ke tahap berikutnya!</p>

          <label class="bh-label">Nama Produk / Link Affiliate</label>
          <input id="bh-aff-prod" class="bh-input" type="text" value="${escapeHtml(affProductDraft)}" placeholder="Contoh: Vacuum Cleaner Portable Mobil & Kasur Tanpa Kabel" />

          <label class="bh-label">Foto Produk / Referensi Visual (Opsional, maks 3 foto)</label>
          <input id="bh-aff-files" class="bh-input" type="file" accept="image/*" multiple />
          ${renderAttachmentThumbsHtml(affAttachments, "data-bh-del-aff-att")}

          <label class="bh-label">Mode Produksi Affiliate</label>
          <select id="bh-aff-mode" class="bh-input">
            <option value="staged" ${affExecModeDraft === "staged" ? "selected" : ""}>Bertahap + Preview &amp; ACC (Naskah dulu → Preview/Revisi → ACC → Generate Video)</option>
            <option value="parallel" ${affExecModeDraft === "parallel" ? "selected" : ""}>Paralel Langsung (Naskah + Semua Variasi Video Jalan Serentak)</option>
          </select>

          <label class="bh-label">Target Program Affiliate</label>
          <select id="bh-aff-plat" class="bh-input">
            <option value="Shopee Video + TikTok Affiliate" ${affPlatformDraft.indexOf("Shopee Video + TikTok") >= 0 ? "selected" : ""}>Shopee Video (Keranjang Oranye) + TikTok Affiliate</option>
            <option value="TikTok Keranjang Kuning" ${affPlatformDraft === "TikTok Keranjang Kuning" ? "selected" : ""}>TikTok Shop (Keranjang Kuning)</option>
            <option value="Shopee Video Keranjang Oranye" ${affPlatformDraft === "Shopee Video Keranjang Oranye" ? "selected" : ""}>Shopee Video (Keranjang Oranye)</option>
            <option value="FB Reels + IG Reels + YT Shorts" ${affPlatformDraft.indexOf("FB Reels") >= 0 ? "selected" : ""}>FB Reels + IG Reels + YT Shorts (Link Bio/Komentar)</option>
          </select>

          <label class="bh-label">Gaya Hook Video</label>
          <select id="bh-aff-hook" class="bh-input">
            <option value="Masalah Harian -> Solusi Cepat -> CTA Keranjang" ${affHookDraft.indexOf("Masalah Harian") >= 0 ? "selected" : ""}>Masalah Harian → Solusi Cepat → CTA Keranjang</option>
            <option value="Review Jujur Unboxing + Tes Kekuatan" ${affHookDraft.indexOf("Review Jujur") >= 0 ? "selected" : ""}>Review Jujur Unboxing + Tes Kekuatan Produk</option>
            <option value="Komparasi Barang Biasa vs Produk Ini" ${affHookDraft.indexOf("Komparasi") >= 0 ? "selected" : ""}>Komparasi Barang Biasa vs Produk Rekomendasi</option>
            <option value="Racun Aesthetic Rumah Rapi Minimalis" ${affHookDraft.indexOf("Racun Aesthetic") >= 0 ? "selected" : ""}>Racun Aesthetic Kamar / Rumah Rapi</option>
          </select>

          <label class="bh-label">Jumlah Variasi Video Unik (1 Akun Muse Video = 1 Variasi)</label>
          <select id="bh-aff-vars" class="bh-input">
            <option value="3" ${affVariationsDraft === 3 ? "selected" : ""}>3 Variasi Video (3 Akun Muse Video)</option>
            <option value="5" ${affVariationsDraft === 5 ? "selected" : ""}>5 Variasi Video (5 Akun Muse Video Penuh)</option>
            <option value="1" ${affVariationsDraft === 1 ? "selected" : ""}>1 Video Cepat</option>
          </select>

          <label class="bh-label">Keunggulan / Diskon / Arahan Visual</label>
          <input id="bh-aff-notes" class="bh-input" type="text" value="${escapeHtml(affNotesDraft)}" placeholder="Contoh: Filter bisa dicuci, baterai awet, tampilkan warna putih sesuai foto" />

          <button id="bh-run-affiliate-btn" class="btn primary" type="button" ${hubBusy ? "disabled" : ""}>
            ${
              affExecModeDraft === "staged"
                ? "Mulai Tahap 1 Naskah (Preview & ACC → Lanjut Video) →"
                : "Generate Script & Video Paralel di Akun Muse →"
            }
          </button>
        </div>

        <div class="bh-panel">
          <div class="bh-toolbar-between">
            <div>
              <div class="bh-panel-title">Riwayat Proyek Affiliate, Preview Video &amp; FFmpeg</div>
              <p class="bh-subtext">Klik <strong>👁️ Preview &amp; Revisi</strong> untuk menonton video hasil agen, memberi revisi/referensi foto, lalu ACC sebelum masuk Auto-Post.</p>
            </div>
          </div>
          <div class="bh-list-wrap">${affListHtml}</div>
        </div>
      </div>
    `;
  }

  /* ==================== TAB 4: MULTI-MUSE UNIVERSAL LISTING ==================== */
  if (hubState.activeTab === "listing") {
    const listingRows = hubState.listings
      .map(
        (it) => `
        <div class="bh-list-item">
          <div>
            <div class="bh-item-title">
              <span class="wx-brand-tag">${it.category === "digital" ? "Produk Digital" : it.category === "music" ? "Lagu & Audio" : "Shopee/TikTok"}</span>
              ${escapeHtml(it.title)}
            </div>
            <div class="bh-subtext">Etalase: <strong>${escapeHtml(it.marketplace)}</strong> • Harga: Rp ${escapeHtml(it.price)} • File/Aset: ${escapeHtml(it.assetLink || "-")}</div>
            <div class="bh-subtext">${escapeHtml(it.seoDesc)}</div>
          </div>
          <div class="dash-ops-cell">
            <button class="mini-btn" type="button" data-bh-copy-listing="${escapeHtml(it.id)}">Salin Paket</button>
            <button class="btn mini-test-btn primary" type="button" data-bh-open-market="${escapeHtml(it.id)}">Buka Toko →</button>
            <button class="mini-btn danger" type="button" data-bh-del-listing="${escapeHtml(it.id)}">✕</button>
          </div>
        </div>
      `
      )
      .join("");

    bodyHtml = `
      <div class="bh-grid-sidebar">
        <div class="bh-panel">
          <div class="bh-panel-title">Batch Listing Multi-Agen + Foto Referensi &amp; Preview/ACC</div>
          <p class="bh-subtext">Unggah foto produk/screenshot kompetitor (opsional), lalu jalankan bertahap agar Anda bisa preview, revisi, &amp; ACC tiap hasil agen sebelum upload ke toko.</p>

          <label class="bh-label">Kategori Listing</label>
          <select id="bh-list-cat" class="bh-input">
            <option value="digital" ${listCategoryDraft === "digital" ? "selected" : ""}>Produk Digital (Lynk.id, Gumroad, Shopee Non-Fisik)</option>
            <option value="music" ${listCategoryDraft === "music" ? "selected" : ""}>Lagu, Beatpack &amp; Lisensi Audio (SoundOn, RouteNote, BeatStars)</option>
            <option value="shopee" ${listCategoryDraft === "shopee" ? "selected" : ""}>Optimasi Produk Baru Shopee / TikTok (Dari Kompetitor)</option>
          </select>

          <label class="bh-label">Mode Eksekusi Listing</label>
          <select id="bh-list-mode" class="bh-input">
            <option value="staged" ${listExecModeDraft === "staged" ? "selected" : ""}>Bertahap + Preview &amp; ACC (Cek &amp; revisi agen per tahap)</option>
            <option value="parallel" ${listExecModeDraft === "parallel" ? "selected" : ""}>Paralel Serentak (Semua agen jalan bersamaan)</option>
          </select>

          <label class="bh-label">Foto Produk / Screenshot Kompetitor (Opsional, maks 3 foto)</label>
          <input id="bh-ss-upload" class="bh-input" type="file" accept="image/*" multiple />
          ${renderAttachmentThumbsHtml(uploadedCompetitorImages, "data-bh-del-list-att")}
          ${
            uploadedCompetitorImages.length > 0
              ? `<div class="bh-subtext" style="margin-top:4px;"><button id="bh-send-ss-direct" class="mini-btn" type="button">Atau Bedah Foto Langsung di 1 Akun Muse ⚡</button></div>`
              : ""
          }

          <label class="bh-label">Daftar Judul Produk / Lagu (1 Baris = 1 Item / Agen)</label>
          <textarea id="bh-list-items" class="bh-textarea" rows="4" placeholder="Contoh:\n50 Template Canva Kemasan Kopi\nE-Book Panduan Jualan Lagu AI\nPack Hook Video Affiliate">${escapeHtml(listBatchTextDraft)}</textarea>

          <div class="bh-grid-2">
            <div>
              <label class="bh-label">Marketplace Gratis Tujuan</label>
              <input id="bh-list-market" class="bh-input" type="text" value="${escapeHtml(listMarketDraft)}" />
            </div>
            <div>
              <label class="bh-label">Harga Default (Rp)</label>
              <input id="bh-list-price" class="bh-input" type="text" value="${escapeHtml(listPriceDraft)}" />
            </div>
          </div>

          <label class="bh-label">Link Folder Google Drive 10 TB / Lokasi File Master</label>
          <input id="bh-list-drive" class="bh-input" type="text" value="${escapeHtml(listDriveDraft)}" placeholder="https://drive.google.com/drive/folders/..." />

          <button id="bh-dispatch-listing-btn" class="btn primary" type="button" ${hubBusy ? "disabled" : ""}>
            ${
              listExecModeDraft === "staged"
                ? "Mulai Produksi Listing (Bertahap + Preview & ACC) →"
                : "Bagi ke Beberapa Agen Muse Paralel & Buat Listing →"
            }
          </button>
        </div>

        <div class="bh-panel">
          <div class="bh-toolbar-between">
            <div>
              <div class="bh-panel-title">Katalog Paket Listing Siap Upload (${hubState.listings.length})</div>
              <p class="bh-subtext">Ekspor ke CSV/Excel untuk Mass Upload Seller Centre gratis, atau klik "Buka Toko" untuk menempel paket SEO di WebView terisolasi.</p>
            </div>
            <button id="bh-export-csv-btn" class="btn mini-test-btn primary" type="button">
              Unduh CSV Mass Upload (.csv)
            </button>
          </div>
          <div class="bh-list-wrap">${listingRows}</div>
        </div>
      </div>
    `;
  }

  /* ==================== TAB 5: AUTO-POST MULTI-CHANNEL GRATIS ==================== */
  if (hubState.activeTab === "autopost") {
    const channelKeys = [
      { id: "YTStudio", label: "YouTube Studio (Video & Shorts)" },
      { id: "FB-IG", label: "Meta Business Suite (FB & IG Reels)" },
      { id: "TikTok", label: "TikTok Studio (Video & Keranjang)" },
      { id: "Shopee", label: "Shopee Video (Keranjang Oranye)" },
    ];

    const checksHtml = channelKeys
      .map(
        (ck) => `
        <label class="bh-check-label">
          <input type="checkbox" data-bh-post-ch="${escapeHtml(ck.id)}" ${postChannelsDraft[ck.id] ? "checked" : ""} />
          <span>${escapeHtml(ck.label)}</span>
        </label>
      `
      )
      .join("");

    const postRows =
      hubState.posts.length === 0
        ? `<div class="modal-hint">Antrean posting masih kosong. Tambahkan dari form kiri atau kirim dari tab Affiliate.</div>`
        : hubState.posts
            .map(
              (pt) => `
            <div class="bh-list-item">
              <div>
                <div class="bh-item-title">
                  ${escapeHtml(pt.title)}
                  <span class="dash-status-pill ${pt.status === "posted" ? "ok" : "warn"}">${pt.status === "posted" ? "Selesai" : "Siap Tayang"}</span>
                </div>
                <div class="bh-subtext">Jadwal: <strong>${escapeHtml(pt.scheduleNote)}</strong></div>
                <div class="bh-subtext">${escapeHtml(pt.caption)} ${escapeHtml(pt.hashtags)}</div>
                <div class="bh-chips-wrap">
                  ${pt.channels
                    .map(
                      (ch) =>
                        `<button class="mini-btn" type="button" data-bh-launch-post="${escapeHtml(pt.id)}" data-bh-launch-ch="${escapeHtml(ch)}">Salin &amp; Buka ${escapeHtml(ch)} ↗</button>`
                    )
                    .join("")}
                </div>
              </div>
              <div class="dash-ops-cell">
                <button class="mini-btn" type="button" data-bh-mark-posted="${escapeHtml(pt.id)}">${pt.status === "posted" ? "Ulangi" : "Tandai Tayang"}</button>
                <button class="mini-btn danger" type="button" data-bh-del-post="${escapeHtml(pt.id)}">✕</button>
              </div>
            </div>
          `
            )
            .join("");

    bodyHtml = `
      <div class="bh-grid-sidebar">
        <div class="bh-panel">
          <div class="bh-panel-title">Jadwal Posting Gratis (YT • FB • IG • TikTok • Shopee)</div>
          <p class="bh-subtext">Tanpa biaya API bulanan: gunakan fitur Schedule resmi gratis di dalam WebView terisolasi <strong>YouTube Studio</strong>, <strong>Meta Business Suite</strong> (FB+IG), &amp; <strong>TikTok Studio</strong>.</p>

          <label class="bh-label">Judul Video / Konten</label>
          <input id="bh-post-title" class="bh-input" type="text" value="${escapeHtml(postTitleDraft)}" placeholder="Contoh: Tips Dapur Rapi Minimalis #1" />

          <div class="bh-toolbar-between">
            <label class="bh-label">Caption &amp; CTA</label>
            <button id="bh-ai-caption-btn" class="mini-btn" type="button">Racik Caption di Muse Teks ⚡</button>
          </div>
          <textarea id="bh-post-caption" class="bh-textarea" rows="3" placeholder="Tulis caption atau minta Muse Teks buatkan variasi hook...">${escapeHtml(postCaptionDraft)}</textarea>

          <label class="bh-label">Hashtag</label>
          <input id="bh-post-tags" class="bh-input" type="text" value="${escapeHtml(postHashtagsDraft)}" />

          <label class="bh-label">Waktu Jadwal Tayang</label>
          <input id="bh-post-sched" class="bh-input" type="text" value="${escapeHtml(postScheduleDraft)}" />

          <label class="bh-label">Pilih Kanal Distribusi Gratis:</label>
          <div class="bh-checks-group">${checksHtml}</div>

          <button id="bh-add-post-btn" class="btn primary" type="button">
            + Masukkan ke Antrean Posting Lintas Kanal
          </button>
        </div>

        <div class="bh-panel">
          <div class="bh-panel-title">Antrean Distribusi Multi-Kanal (${hubState.posts.length})</div>
          <p class="bh-subtext">Klik tombol kanal pada item di bawah: aplikasi otomatis menyalin Judul + Caption + Hashtag ke clipboard MacBook Anda dan langsung membuka sesi studio kanal tersebut.</p>
          <div class="bh-list-wrap">${postRows}</div>
        </div>
      </div>
    `;
  }

  return `
    <div class="${overlayClass}" role="dialog" aria-modal="true">
      <div class="modal-card dashboard-modal-card bh-modal-card">
        <div class="dash-head-row">
          <div>
            <div class="modal-title">Hub Bisnis &amp; Estafet A2A Gratis (MacBook Big Sur Edition)</div>
            <div class="modal-desc">
              Muse Video: <strong>${countMuseVid}</strong> • Muse Teks: <strong>${countMuseTxt}</strong> • Google AI Pro: <strong>${countGooglePro}</strong> • Kanal Posting/Toko: <strong>${countPublisher}</strong> (100% Tanpa API Berbayar)
            </div>
          </div>
          <button id="modal-cancel-btn" class="btn" type="button">Tutup ✕</button>
        </div>

        <div class="bh-tabs-bar">
          <button class="wx-tool-chip ${hubState.activeTab === "setup" ? "active" : ""}" data-bh-tab="setup" type="button">1. Setup Gratis &amp; 15 Akun</button>
          <button class="wx-tool-chip ${hubState.activeTab === "flows" ? "active" : ""}" data-bh-tab="flows" type="button">2. Alur Bisnis (Manual)</button>
          <button class="wx-tool-chip ${hubState.activeTab === "affiliate" ? "active" : ""}" data-bh-tab="affiliate" type="button">3. Affiliate Video</button>
          <button class="wx-tool-chip ${hubState.activeTab === "listing" ? "active" : ""}" data-bh-tab="listing" type="button">4. Multi-Muse Listing (Digital/Lagu/Shopee)</button>
          <button class="wx-tool-chip ${hubState.activeTab === "autopost" ? "active" : ""}" data-bh-tab="autopost" type="button">5. Auto-Post (YT/FB/IG/TikTok)</button>
        </div>

        ${hubNotice ? `<div class="bh-notice-bar">${escapeHtml(hubNotice)}</div>` : ""}

        <div class="bh-scroll-body">
          ${bodyHtml}
        </div>
      </div>
    </div>
  `;
}

export function bindBusinessHubEvents(bridge: BusinessHubBridge): void {
  document.querySelectorAll<HTMLButtonElement>("[data-bh-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.bhTab as HubTabId | undefined;
      if (!next) return;
      hubState.activeTab = next;
      hubNotice = "";
      saveHubState();
      bridge.rerender();
    });
  });

  /* ---- TAB 1 EVENTS ---- */
  document.querySelector<HTMLButtonElement>("#bh-enable-lowram-btn")?.addEventListener("click", async () => {
    const snap0 = bridge.getSnapshot();
    if (!snap0 || hubBusy) return;
    hubBusy = true;
    bridge.rerender();
    try {
      let snap = await invoke<ManagerSnapshot>("update_app_settings", {
        minimizeToTray: snap0.settings.minimizeToTray,
        globalShortcut: snap0.settings.globalShortcut,
        autoApprove: true,
        isolateSameProxyKeepAlive: true,
        silentSyncIntervalMins: 0,
        enableProtocolTransport: true,
        useChromiumBrowser: true,
        uiZoomPercent: snap0.settings.uiZoomPercent ?? 100,
        replyNotificationEnabled: snap0.settings.replyNotificationEnabled ?? true,
        replySoundEnabled: snap0.settings.replySoundEnabled ?? true,
        replySoundPreset: snap0.settings.replySoundPreset ?? "glass",
        replySoundVolume: snap0.settings.replySoundVolume ?? 85,
        replySoundCustomName: snap0.settings.replySoundCustomName ?? null,
        replySoundCustomDataUrl: snap0.settings.replySoundCustomDataUrl ?? null,
        notifyOnlyWhenBackground: snap0.settings.notifyOnlyWhenBackground ?? true,
      });
      for (let i = 0; i < snap.accounts.length; i++) {
        const acc = snap.accounts[i];
        if (acc.providerId === "muse" && !acc.lightweightChat) {
          snap = await invoke<ManagerSnapshot>("set_account_lightweight_chat", {
            providerId: acc.providerId,
            uuid: acc.uuid,
            enabled: true,
          });
        }
      }
      bridge.applySnapshot(snap);
      hubNotice =
        "Mode Hemat RAM + Chrome/Brave Terisolasi aktif! Semua akun Muse memakai protokol ringan ⚡ & semua akun web memakai Chrome/Brave terisolasi (Proxy & Timezone ikut per akun).";
    } catch (err) {
      hubNotice = "Gagal menyimpan pengaturan hemat RAM: " + String(err);
    } finally {
      hubBusy = false;
      bridge.rerender();
    }
  });

  document.querySelector<HTMLButtonElement>("#bh-toggle-chromium-btn")?.addEventListener("click", async () => {
    const snap0 = bridge.getSnapshot();
    if (!snap0 || hubBusy) return;
    const current =
      typeof snap0.settings.useChromiumBrowser === "boolean"
        ? snap0.settings.useChromiumBrowser
        : Boolean(snap0.legacyWebkit);
    const nextVal = !current;
    hubBusy = true;
    bridge.rerender();
    try {
      const snap = await invoke<ManagerSnapshot>("update_app_settings", {
        minimizeToTray: snap0.settings.minimizeToTray,
        globalShortcut: snap0.settings.globalShortcut,
        autoApprove: snap0.settings.autoApprove,
        isolateSameProxyKeepAlive: snap0.settings.isolateSameProxyKeepAlive,
        silentSyncIntervalMins: snap0.settings.silentSyncIntervalMins,
        enableProtocolTransport: snap0.settings.enableProtocolTransport ?? true,
        useChromiumBrowser: nextVal,
        uiZoomPercent: snap0.settings.uiZoomPercent ?? 100,
        replyNotificationEnabled: snap0.settings.replyNotificationEnabled ?? true,
        replySoundEnabled: snap0.settings.replySoundEnabled ?? true,
        replySoundPreset: snap0.settings.replySoundPreset ?? "glass",
        replySoundVolume: snap0.settings.replySoundVolume ?? 85,
        replySoundCustomName: snap0.settings.replySoundCustomName ?? null,
        replySoundCustomDataUrl: snap0.settings.replySoundCustomDataUrl ?? null,
        notifyOnlyWhenBackground: snap0.settings.notifyOnlyWhenBackground ?? true,
      });
      bridge.applySnapshot(snap);
      hubNotice = nextVal
        ? "Mode Chrome/Brave Terisolasi AKTIF untuk semua akun (Proxy & Timezone ikut per akun)."
        : "Mode Chrome/Brave Terisolasi dimatikan (kembali ke WebView bawaan).";
    } catch (err) {
      hubNotice = "Gagal mengubah mode browser: " + String(err);
    } finally {
      hubBusy = false;
      bridge.rerender();
    }
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-open-chromium-provider][data-bh-open-chromium-uuid]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const pid = btn.dataset.bhOpenChromiumProvider;
      const uid = btn.dataset.bhOpenChromiumUuid;
      if (!pid || !uid || hubBusy) return;
      hubBusy = true;
      bridge.rerender();
      try {
        const snap = await invoke<ManagerSnapshot>("open_account_in_chromium", {
          providerId: pid,
          uuid: uid,
        });
        bridge.applySnapshot(snap);
        hubNotice = snap.notice || "Akun dibuka di Chrome / Brave terisolasi (Proxy & Timezone ikut).";
      } catch (err) {
        hubNotice = "Gagal membuka Chrome/Brave terisolasi: " + String(err);
      } finally {
        hubBusy = false;
        bridge.rerender();
      }
    });
  });

  document.querySelector<HTMLButtonElement>("#bh-install-presets-btn")?.addEventListener("click", async () => {
    const snap0 = bridge.getSnapshot();
    if (!snap0 || hubBusy) return;
    hubBusy = true;
    bridge.rerender();
    let addedCount = 0;
    try {
      let snap = snap0;
      for (let i = 0; i < FREE_CHANNEL_PRESETS.length; i++) {
        const p = FREE_CHANNEL_PRESETS[i];
        const hostCheck = p.entryUrl.replace("https://", "").split("/")[0].toLowerCase();
        const exists = (snap.customProviders || []).some(
          (cp) => cp.entryUrl.toLowerCase().indexOf(hostCheck) >= 0
        );
        if (!exists) {
          snap = await invoke<ManagerSnapshot>("add_custom_provider", {
            name: p.name,
            shortName: p.shortName,
            entryUrl: p.entryUrl,
            allowedHosts: p.allowedHosts,
          });
          addedCount++;
        }
      }
      bridge.applySnapshot(snap);
      hubNotice =
        addedCount > 0
          ? `Berhasil memasang ${addedCount} kanal gratis di sidebar kiri! Sekarang Anda bisa menambah 5 akun GooglePro serta login ke YouTube Studio, FB/IG, TikTok, Shopee, Lynk.id & BeatStars.`
          : "Semua kanal WebView gratis sudah terpasang di sidebar Anda.";
    } catch (err) {
      hubNotice = "Gagal menambah kanal gratis: " + String(err);
    } finally {
      hubBusy = false;
      bridge.rerender();
    }
  });

  document.querySelectorAll<HTMLSelectElement>("[data-bh-role-key]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const k = sel.dataset.bhRoleKey;
      if (!k) return;
      hubState.roleOverrides[k] = sel.value as AgentPoolRole;
      saveHubState();
      hubNotice = "Peran akun berhasil diperbarui.";
      bridge.rerender();
    });
  });

  /* ---- TAB 2 EVENTS: MANUAL FLOWS ---- */
  document.querySelector<HTMLButtonElement>("#bh-toggle-builder-btn")?.addEventListener("click", () => {
    builderVisible = !builderVisible;
    bridge.rerender();
  });

  document.querySelector<HTMLInputElement>("#bh-cf-name")?.addEventListener("input", (e) => {
    builderNameDraft = (e.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLInputElement>("#bh-cf-input-label")?.addEventListener("input", (e) => {
    builderInputDraft = (e.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLSelectElement>("#bh-cf-mode")?.addEventListener("change", (e) => {
    builderModeDraft = (e.target as HTMLSelectElement).value as HubFlowExecutionMode;
  });
  document.querySelector<HTMLInputElement>("#bh-cf-target")?.addEventListener("input", (e) => {
    builderTargetDraft = (e.target as HTMLInputElement).value;
  });

  document.querySelectorAll<HTMLSelectElement>("[data-bh-step-pool]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const idx = Number(sel.dataset.bhStepPool);
      if (builderStepsDraft[idx]) {
        builderStepsDraft[idx].pool = sel.value as "google_pro" | "muse_text" | "muse_video";
      }
    });
  });
  document.querySelectorAll<HTMLInputElement>("[data-bh-step-inst]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const idx = Number(inp.dataset.bhStepInst);
      if (builderStepsDraft[idx]) {
        builderStepsDraft[idx].instruction = inp.value;
      }
    });
  });
  document.querySelectorAll<HTMLButtonElement>("[data-bh-del-step]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.bhDelStep);
      if (builderStepsDraft.length > 1) {
        builderStepsDraft.splice(idx, 1);
        bridge.rerender();
      }
    });
  });
  document.querySelector<HTMLButtonElement>("#bh-add-step-btn")?.addEventListener("click", () => {
    builderStepsDraft.push({
      pool: "muse_text",
      instruction: "Olahan lanjutan berdasarkan output tahap sebelumnya yang sudah di-ACC.",
    });
    bridge.rerender();
  });

  document.querySelector<HTMLButtonElement>("#bh-save-flow-btn")?.addEventListener("click", () => {
    const cleanName = builderNameDraft.trim();
    if (!cleanName) {
      hubNotice = "Masukkan nama alur bisnis terlebih dahulu.";
      bridge.rerender();
      return;
    }
    hubState.flows.unshift({
      id: "flow-" + Date.now(),
      name: cleanName,
      inputLabel: builderInputDraft.trim() || "Input Proyek",
      mode: builderModeDraft,
      targetNote: builderTargetDraft.trim() || "Output Bisnis",
      steps: JSON.parse(JSON.stringify(builderStepsDraft)) as CustomFlowStep[],
    });
    builderNameDraft = "";
    builderVisible = false;
    saveHubState();
    hubNotice = `Alur bisnis manual "${cleanName}" berhasil ditambahkan!`;
    bridge.rerender();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-remove-flow]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.bhRemoveFlow;
      hubState.flows = hubState.flows.filter((f) => f.id !== id);
      saveHubState();
      bridge.rerender();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-run-flow]").forEach((btn) => {
    btn.addEventListener("click", () => {
      flowRunModalFlowId = btn.dataset.bhRunFlow || null;
      bridge.rerender();
    });
  });

  document.querySelector<HTMLButtonElement>("#bh-cancel-run-flow")?.addEventListener("click", () => {
    flowRunModalFlowId = null;
    bridge.rerender();
  });

  document.querySelector<HTMLTextAreaElement>("#bh-flow-run-input")?.addEventListener("input", (e) => {
    flowRunInputDraft = (e.target as HTMLTextAreaElement).value;
  });
  document.querySelector<HTMLInputElement>("#bh-flow-run-style")?.addEventListener("input", (e) => {
    flowRunStyleNoteDraft = (e.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLInputElement>("#bh-flow-run-files")?.addEventListener("change", async (e) => {
    const input = e.target as HTMLInputElement;
    flowRunAttachments = await readUploadedFiles(input.files, flowRunAttachments);
    input.value = "";
    bridge.rerender();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-bh-del-flow-att]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.bhDelFlowAtt);
      if (idx >= 0 && idx < flowRunAttachments.length) {
        flowRunAttachments.splice(idx, 1);
        bridge.rerender();
      }
    });
  });

  document.querySelector<HTMLButtonElement>("#bh-confirm-run-flow")?.addEventListener("click", async () => {
    const snap = bridge.getSnapshot();
    const flow = hubState.flows.find((f) => f.id === flowRunModalFlowId);
    if (!snap || !flow || hubBusy) return;
    const userInput = flowRunInputDraft.trim() || "Jalankan proyek sesuai standar terbaik";
    const styleNote = flowRunStyleNoteDraft.trim();

    const chosenMembers: AccountKey[] = [];
    const roles: GroupMemberRole[] = [];
    const pipelineStages: HubGroupPipelineStage[] = [];
    const usedKeys = new Set<string>();

    for (let i = 0; i < flow.steps.length; i++) {
      const st = flow.steps[i];
      const candidates = getSortedPoolAccounts(snap, st.pool);
      let picked: AccountRecord | null = null;
      for (let c = 0; c < candidates.length; c++) {
        const k = accountKeyStr(candidates[c]);
        if (!usedKeys.has(k)) {
          picked = candidates[c];
          break;
        }
      }
      if (!picked && candidates.length > 0) {
        picked = candidates[0];
      }
      if (picked) {
        const k = accountKeyStr(picked);
        const memberKey: AccountKey = { providerId: picked.providerId, uuid: picked.uuid };
        if (!usedKeys.has(k)) {
          chosenMembers.push(memberKey);
          usedKeys.add(k);
        }
        const resolvedInst = st.instruction.replace(/\{input\}/g, userInput);
        roles.push({
          member: memberKey,
          role: `Tahap ${i + 1} (${poolLabel(st.pool)}): ${resolvedInst}`,
        });
        pipelineStages.push({
          label: `Tahap ${i + 1} · ${poolLabel(st.pool).split(" (")[0]}`,
          pool: st.pool,
          member: memberKey,
          memberAlias: picked.alias || "Agen",
          instruction: resolvedInst,
          approved: false,
        });
      }
    }

    const isStaged = flow.mode === "staged";
    const firstStage = pipelineStages[0];
    const promptLines = isStaged && firstStage
      ? [
          `PROYEK BERTAHAP (TAHAP 1 dari ${pipelineStages.length}): ${flow.name}`,
          `INPUT UTAMA: ${userInput}`,
          ...(styleNote ? [`REFERENSI GAYA / ARAHAN USER: ${styleNote}`] : []),
          ...(flowRunAttachments.length > 0
            ? [`LAMPIRAN REFERENSI: ${flowRunAttachments.map((a) => a.name).join(", ")} (ikuti referensi visual ini)`]
            : []),
          "",
          `TUGAS TAHAP 1 UNTUK @${firstStage.memberAlias}:`,
          firstStage.instruction,
          "",
          "Catatan: Agen tahap selanjutnya sedang menunggu Preview & ACC dari user. Berikan hasil terbaik untuk tahap 1 saja agar user bisa preview & revisi bila perlu.",
        ]
      : [
          `PROYEK ALUR BISNIS: ${flow.name}`,
          `INPUT UTAMA: ${userInput}`,
          ...(styleNote ? [`REFERENSI GAYA / ARAHAN USER: ${styleNote}`] : []),
          "",
          "PANDUAN ANTAR-AGEN:",
          ...flow.steps.map(
            (st, idx) =>
              `- Tahap ${idx + 1} [${poolLabel(st.pool)}]: ${st.instruction.replace(/\{input\}/g, userInput)}`
          ),
        ];

    const wfMode: GroupWorkflowMode = flow.mode === "staged" ? "parallel" : flow.mode;

    hubBusy = true;
    try {
      await dispatchRealGroupWorkflow(
        bridge,
        `[Alur] ${flow.name.slice(0, 28)}`,
        wfMode,
        chosenMembers,
        roles,
        `Target Distribusi: ${flow.targetNote}${styleNote ? ` | Arahan Gaya: ${styleNote}` : ""}`,
        promptLines.join("\n"),
        {
          initialTargets: isStaged && firstStage ? [firstStage.member] : undefined,
          attachments: flowRunAttachments.slice(),
          pipeline:
            pipelineStages.length > 0
              ? {
                  flowName: flow.name,
                  kind: "flow",
                  currentStageIdx: 0,
                  stages: pipelineStages,
                  userInput,
                  styleNote,
                  createdAtMs: Date.now(),
                }
              : null,
        }
      );
      flowRunModalFlowId = null;
      flowRunInputDraft = "";
      flowRunStyleNoteDraft = "";
      flowRunAttachments = [];
    } catch (err) {
      hubNotice = "Gagal menjalankan alur produksi: " + String(err);
      bridge.rerender();
    } finally {
      hubBusy = false;
    }
  });

  /* ---- TAB 3 EVENTS: AFFILIATE VIDEO ---- */
  document.querySelector<HTMLInputElement>("#bh-aff-prod")?.addEventListener("input", (e) => {
    affProductDraft = (e.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLSelectElement>("#bh-aff-mode")?.addEventListener("change", (e) => {
    affExecModeDraft = (e.target as HTMLSelectElement).value as "staged" | "parallel";
    bridge.rerender();
  });
  document.querySelector<HTMLSelectElement>("#bh-aff-plat")?.addEventListener("change", (e) => {
    affPlatformDraft = (e.target as HTMLSelectElement).value;
  });
  document.querySelector<HTMLSelectElement>("#bh-aff-hook")?.addEventListener("change", (e) => {
    affHookDraft = (e.target as HTMLSelectElement).value;
  });
  document.querySelector<HTMLSelectElement>("#bh-aff-vars")?.addEventListener("change", (e) => {
    affVariationsDraft = Number((e.target as HTMLSelectElement).value) || 3;
  });
  document.querySelector<HTMLInputElement>("#bh-aff-notes")?.addEventListener("input", (e) => {
    affNotesDraft = (e.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLInputElement>("#bh-aff-files")?.addEventListener("change", async (e) => {
    const input = e.target as HTMLInputElement;
    affAttachments = await readUploadedFiles(input.files, affAttachments);
    input.value = "";
    bridge.rerender();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-bh-del-aff-att]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.bhDelAffAtt);
      if (idx >= 0 && idx < affAttachments.length) {
        affAttachments.splice(idx, 1);
        bridge.rerender();
      }
    });
  });
  document.querySelectorAll<HTMLButtonElement>("[data-bh-open-group]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const gid = btn.dataset.bhOpenGroup;
      if (!gid) return;
      await bridge.closeHubAndFocusGroup(gid);
    });
  });

  document.querySelector<HTMLButtonElement>("#bh-run-affiliate-btn")?.addEventListener("click", async () => {
    const snap = bridge.getSnapshot();
    if (!snap || hubBusy) return;
    const prod = affProductDraft.trim();
    if (!prod) {
      hubNotice = "Masukkan nama produk atau link affiliate terlebih dahulu.";
      bridge.rerender();
      return;
    }

    const txtPool = getSortedPoolAccounts(snap, "muse_text");
    const vidPool = getSortedPoolAccounts(snap, "muse_video");
    const members: AccountKey[] = [];
    const roles: GroupMemberRole[] = [];
    const pipelineStages: HubGroupPipelineStage[] = [];
    const seen = new Set<string>();

    if (txtPool.length > 0) {
      const writer = txtPool[0];
      const mk = { providerId: writer.providerId, uuid: writer.uuid };
      members.push(mk);
      seen.add(accountKeyStr(writer));
      const scriptInst = `Buat ${affVariationsDraft} naskah hook affiliate 15 detik berbeda (Hook 3 detik pertama + Isi + CTA keranjang) + caption & hashtag untuk "${prod}" di ${affPlatformDraft} dengan gaya ${affHookDraft}.`;
      roles.push({
        member: mk,
        role: `Penulis Script Affiliate: ${scriptInst}`,
      });
      pipelineStages.push({
        label: "Tahap 1 · Script & Hook",
        pool: "muse_text",
        member: mk,
        memberAlias: writer.alias || "Muse Teks",
        instruction: scriptInst,
        approved: false,
      });
    }

    for (let i = 0; i < Math.min(affVariationsDraft, vidPool.length); i++) {
      const vAcc = vidPool[i];
      const k = accountKeyStr(vAcc);
      if (seen.has(k)) continue;
      const mk = { providerId: vAcc.providerId, uuid: vAcc.uuid };
      members.push(mk);
      seen.add(k);
      const vidInst = `Render klip video affiliate vertikal 9:16 Variasi #${i + 1} untuk "${prod}" mengikuti naskah & foto referensi yang sudah di-ACC di atas (gaya ${affHookDraft}, sudut kamera & pembuka unik anti-duplikat).`;
      roles.push({
        member: mk,
        role: `Generator Video Affiliate Variasi #${i + 1}: ${vidInst}`,
      });
      pipelineStages.push({
        label: `Tahap ${pipelineStages.length + 1} · Video #${i + 1}`,
        pool: "muse_video",
        member: mk,
        memberAlias: vAcc.alias || `Muse Video ${i + 1}`,
        instruction: vidInst,
        approved: false,
      });
    }

    const newCamp: AffiliateCampaignItem = {
      id: "AFF-" + Date.now(),
      product: prod,
      platform: affPlatformDraft,
      hookStyle: affHookDraft,
      variations: affVariationsDraft,
      promoNotes: affNotesDraft.trim(),
      createdAt: new Date().toLocaleString("id-ID"),
      groupId: null,
    };
    hubState.affiliates.unshift(newCamp);
    saveHubState();

    const isStaged = affExecModeDraft === "staged" && pipelineStages.length > 0;
    const prompt = isStaged
      ? [
          `PROYEK VIDEO AFFILIATE BERTAHAP (TAHAP 1: NASKAH & KONSEP VISUAL)`,
          `Produk: ${prod}`,
          `Target Kanal: ${affPlatformDraft}`,
          `Gaya Hook: ${affHookDraft}`,
          `Poin Promo / Arahan Visual: ${affNotesDraft || "Harga promo & kualitas terbaik"}`,
          ...(affAttachments.length > 0
            ? [`Foto Produk / Referensi Terlampir: ${affAttachments.map((a) => a.name).join(", ")}`]
            : []),
          "",
          `TUGAS TAHAP 1 UNTUK @${pipelineStages[0].memberAlias}:`,
          pipelineStages[0].instruction,
          "",
          "Catatan: Akun Muse Video sedang standby menunggu Preview & ACC naskah dari user sebelum merender video.",
        ].join("\n")
      : [
          `PROYEK VIDEO AFFILIATE PARALEL (${affVariationsDraft} VARIASI ANTI-DUPLIKAT)`,
          `Produk: ${prod}`,
          `Target Kanal: ${affPlatformDraft}`,
          `Gaya Hook: ${affHookDraft}`,
          `Poin Promo/Komisi: ${affNotesDraft || "Harga promo & kualitas terbaik"}`,
          ...(affAttachments.length > 0
            ? [`Foto Produk / Referensi Terlampir: ${affAttachments.map((a) => a.name).join(", ")}`]
            : []),
          "",
          "TUGAS:",
          `1. Buat ${affVariationsDraft} variasi script 15 detik (Hook 3 detik pertama + Isi + CTA klik keranjang) beserta caption & hashtag.`,
          `2. Masing-masing akun Muse Video langsung men-generate video vertikal 9:16 sesuai nomor variasinya dan foto referensi.`,
        ].join("\n");

    hubBusy = true;
    try {
      const gid = await dispatchRealGroupWorkflow(
        bridge,
        `[Affiliate] ${prod.slice(0, 24)}`,
        "parallel",
        members,
        roles,
        `Kampanye Affiliate ${affPlatformDraft} • Produk: ${prod}${affNotesDraft ? ` | Arahan: ${affNotesDraft}` : ""}`,
        prompt,
        {
          initialTargets: isStaged ? [pipelineStages[0].member] : members,
          attachments: affAttachments.slice(),
          pipeline:
            pipelineStages.length > 0
              ? {
                  flowName: `Affiliate: ${prod}`,
                  kind: "affiliate",
                  currentStageIdx: 0,
                  stages: pipelineStages,
                  userInput: prod,
                  styleNote: affNotesDraft.trim(),
                  createdAtMs: Date.now(),
                }
              : null,
        }
      );
      newCamp.groupId = gid;
      saveHubState();
      affProductDraft = "";
      affAttachments = [];
    } catch (err) {
      hubNotice = "Gagal mengirim tugas affiliate: " + String(err);
      bridge.rerender();
    } finally {
      hubBusy = false;
    }
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-aff-ffmpeg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.bhAffFfmpeg;
      const camp = hubState.affiliates.find((a) => a.id === id);
      const slug = (camp ? camp.product : "affiliate")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 25);
      const script = [
        "#!/bin/bash",
        "# Script Rakit Video Affiliate 9:16 Gratis — Dioptimalkan untuk MacBook Pro 2013 (macOS 11 Big Sur)",
        "# Cara pakai di Terminal: chmod +x rakit_" + slug + ".sh && ./rakit_" + slug + ".sh",
        "set -e",
        "echo 'Menggabungkan klip Muse Video menjadi MP4 9:16 (preset ultrafast ramah CPU Intel 2013)...'",
        "printf \"file 'clip1.mp4'\\nfile 'clip2.mp4'\\nfile 'clip3.mp4'\\n\" > daftar_klip.txt",
        "if [ -f voiceover.mp3 ]; then",
        "  ffmpeg -y -f concat -safe 0 -i daftar_klip.txt -i voiceover.mp3 \\",
        "    -vf \"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920\" \\",
        "    -c:v libx264 -preset ultrafast -crf 23 -c:a aac -b:a 128k -shortest output_" + slug + "_9x16.mp4",
        "else",
        "  ffmpeg -y -f concat -safe 0 -i daftar_klip.txt \\",
        "    -vf \"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920\" \\",
        "    -c:v libx264 -preset ultrafast -crf 23 -an output_" + slug + "_9x16.mp4",
        "fi",
        "echo 'Selesai! File siap upload: output_" + slug + "_9x16.mp4'",
      ].join("\n");
      downloadTextFile(`rakit_${slug}.sh`, script, "text/x-shellscript;charset=utf-8");
      hubNotice = "Script FFmpeg ringan MacBook 2013 berhasil diunduh!";
      bridge.rerender();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-aff-to-post]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const camp = hubState.affiliates.find((a) => a.id === btn.dataset.bhAffToPost);
      if (!camp) return;
      hubState.posts.unshift({
        id: "PST-" + Date.now(),
        title: `${camp.product} (${camp.variations} Variasi Affiliate)`,
        caption: `Rekomendasi ${camp.product}! ${camp.promoNotes || "Cek detail & promo spesialnya langsung di keranjang sekarang."}`,
        hashtags: "#racunshopee #tiktokaffiliate #rekomendasi #fyp",
        scheduleNote: "Hari ini • 19:30 WIB",
        channels: ["TikTok", "Shopee", "FB-IG", "YTStudio"],
        status: "queued",
      });
      hubState.activeTab = "autopost";
      saveHubState();
      hubNotice = `Kampanye "${camp.product}" masuk ke Hub Auto-Post!`;
      bridge.rerender();
    });
  });

  /* ---- TAB 4 EVENTS: MULTI-MUSE LISTING ---- */
  document.querySelector<HTMLSelectElement>("#bh-list-cat")?.addEventListener("change", (e) => {
    listCategoryDraft = (e.target as HTMLSelectElement).value as ListingCategory;
    if (listCategoryDraft === "digital") {
      listMarketDraft = "Lynk.id + Gumroad + Shopee Non-Fisik";
    } else if (listCategoryDraft === "music") {
      listMarketDraft = "SoundOn + RouteNote + BeatStars Gratis";
    } else {
      listMarketDraft = "Shopee Seller Centre + TikTok Shop";
    }
    bridge.rerender();
  });
  document.querySelector<HTMLSelectElement>("#bh-list-mode")?.addEventListener("change", (e) => {
    listExecModeDraft = (e.target as HTMLSelectElement).value as "staged" | "parallel";
    bridge.rerender();
  });

  document.querySelector<HTMLTextAreaElement>("#bh-list-items")?.addEventListener("input", (e) => {
    listBatchTextDraft = (e.target as HTMLTextAreaElement).value;
  });
  document.querySelector<HTMLInputElement>("#bh-list-market")?.addEventListener("input", (e) => {
    listMarketDraft = (e.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLInputElement>("#bh-list-price")?.addEventListener("input", (e) => {
    listPriceDraft = (e.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLInputElement>("#bh-list-drive")?.addEventListener("input", (e) => {
    listDriveDraft = (e.target as HTMLInputElement).value;
  });

  document.querySelector<HTMLInputElement>("#bh-ss-upload")?.addEventListener("change", async (e) => {
    const input = e.target as HTMLInputElement;
    uploadedCompetitorImages = await readUploadedFiles(input.files, uploadedCompetitorImages);
    input.value = "";
    if (!listBatchTextDraft.trim() && uploadedCompetitorImages[0]) {
      listBatchTextDraft = uploadedCompetitorImages[0].name
        .replace(/\.[^/.]+$/, "")
        .replace(/[-_]+/g, " ");
    }
    hubNotice = `${uploadedCompetitorImages.length} foto referensi siap dikirim ke Agen!`;
    bridge.rerender();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-bh-del-list-att]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.bhDelListAtt);
      if (idx >= 0 && idx < uploadedCompetitorImages.length) {
        uploadedCompetitorImages.splice(idx, 1);
        bridge.rerender();
      }
    });
  });

  document.querySelector<HTMLButtonElement>("#bh-send-ss-direct")?.addEventListener("click", async () => {
    const snap = bridge.getSnapshot();
    if (!snap || uploadedCompetitorImages.length === 0 || hubBusy) return;
    const museAccs = snap.accounts.filter((a) => a.providerId === "muse" && a.authState !== "logged_out");
    if (museAccs.length === 0) {
      hubNotice = "Login minimal 1 akun Muse terlebih dahulu untuk mengirim lampiran gambar langsung.";
      bridge.rerender();
      return;
    }
    const target = museAccs[0];
    const prompt =
      "Bedah foto/screenshot etalase produk terlampir! Buatkan paket produk baru kita yang jauh lebih menarik: (1) Analisis kelemahan visual kompetitor, (2) Konsep Desain Baru & 3 Slide Foto Mockup Etalase 1:1, (3) Prompt Video Produk 6 detik, (4) Judul Produk SEO Shopee High-CTR 120 karakter, dan (5) Deskripsi Produk lengkap anti-komplain.";
    hubBusy = true;
    try {
      await bridge.closeHubAndFocusAccount(target.providerId, target.uuid);
      const next = await invoke<ManagerSnapshot>("send_direct_message", {
        providerId: target.providerId,
        uuid: target.uuid,
        content: prompt,
        attachments: uploadedCompetitorImages.slice(),
      });
      bridge.applySnapshot(next);
      uploadedCompetitorImages = [];
    } catch (err) {
      hubNotice = "Gagal mengirim screenshot: " + String(err);
      bridge.rerender();
    } finally {
      hubBusy = false;
    }
  });

  document.querySelector<HTMLButtonElement>("#bh-dispatch-listing-btn")?.addEventListener("click", async () => {
    const snap = bridge.getSnapshot();
    if (!snap || hubBusy) return;
    const lines = listBatchTextDraft
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      hubNotice = "Masukkan minimal 1 judul produk/lagu di kotak daftar item.";
      bridge.rerender();
      return;
    }

    for (let i = 0; i < lines.length; i++) {
      hubState.listings.unshift({
        id: "LST-" + Date.now() + "-" + i,
        category: listCategoryDraft,
        title: lines[i],
        marketplace: listMarketDraft,
        price: listPriceDraft,
        assetLink: listDriveDraft,
        seoDesc: "Sedang diracik oleh Agen di Ruang Produksi (Preview & ACC)...",
        status: "dispatched",
      });
    }
    saveHubState();

    const workers = [
      ...getSortedPoolAccounts(snap, "muse_text"),
      ...getSortedPoolAccounts(snap, "google_pro"),
    ];
    const uniqueWorkers: AccountRecord[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < workers.length; i++) {
      const k = accountKeyStr(workers[i]);
      if (!seen.has(k)) {
        uniqueWorkers.push(workers[i]);
        seen.add(k);
      }
    }

    const pickedWorkers = uniqueWorkers.slice(0, Math.max(1, Math.min(5, lines.length)));
    const members: AccountKey[] = pickedWorkers.map((a) => ({
      providerId: a.providerId,
      uuid: a.uuid,
    }));

    const pipelineStages: HubGroupPipelineStage[] = [];
    const roles: GroupMemberRole[] = members.map((m, idx) => {
      const assignedItems = lines.filter((_, li) => li % members.length === idx);
      const spec =
        listCategoryDraft === "digital"
          ? "Buat Judul SEO, 5 Poin Benefit Produk Digital, Deskripsi Lynk.id/Gumroad, & Konsep Cover Bundle 3D"
          : listCategoryDraft === "music"
            ? "Buat Judul Track, Tag Genre/Mood/BPM/Key, Deskripsi Lisensi Komersial BeatStars/SoundOn, & Prompt Artwork Album 3000px"
            : "Buat Judul SEO Shopee 120 Karakter, Deskripsi Bullet Anti-Komplain, Teks 3 Slide Mockup, & Prompt Video Cover 6 Detik";
      const inst = `Fokus kerjakan item berikut -> [${assignedItems.join(" | ")}]. ${spec}.`;
      pipelineStages.push({
        label: `Tahap ${idx + 1} · ${pickedWorkers[idx]?.alias || `Agen #${idx + 1}`}`,
        pool: "muse_text",
        member: m,
        memberAlias: pickedWorkers[idx]?.alias || `Agen #${idx + 1}`,
        instruction: inst,
        approved: false,
      });
      return {
        member: m,
        role: `Agen Listing #${idx + 1}: ${inst}`,
      };
    });

    const catTitle =
      listCategoryDraft === "digital"
        ? "PRODUK DIGITAL"
        : listCategoryDraft === "music"
          ? "LAGU & BEATPACK"
          : "PRODUK SHOPEE / TIKTOK";

    const isStaged = listExecModeDraft === "staged" && pipelineStages.length > 0;
    const prompt = isStaged
      ? [
          `PRODUKSI LISTING BERTAHAP — TAHAP 1 (${catTitle})`,
          `Target Marketplace Gratis: ${listMarketDraft} | Harga Referensi: Rp ${listPriceDraft}`,
          ...(uploadedCompetitorImages.length > 0
            ? [`Foto Referensi Terlampir: ${uploadedCompetitorImages.map((a) => a.name).join(", ")}`]
            : []),
          "",
          `TUGAS TAHAP 1 UNTUK @${pipelineStages[0].memberAlias}:`,
          pipelineStages[0].instruction,
          "",
          "Catatan: Agen lain standby menunggu Preview & ACC tahap 1.",
        ].join("\n")
      : [
          `BATCH LISTING PARALEL MULTI-AGEN (${catTitle})`,
          `Target Marketplace Gratis: ${listMarketDraft} | Harga Referensi: Rp ${listPriceDraft}`,
          ...(uploadedCompetitorImages.length > 0
            ? [`Foto Referensi Terlampir: ${uploadedCompetitorImages.map((a) => a.name).join(", ")}`]
            : []),
          "Setiap agen silakan langsung kerjakan item bagiannya sesuai peran masing-masing secara lengkap & siap copy-paste ke toko:",
          ...lines.map((l, idx) => `${idx + 1}. ${l} (Agen #${(idx % Math.max(1, members.length)) + 1})`),
        ].join("\n");

    hubBusy = true;
    try {
      await dispatchRealGroupWorkflow(
        bridge,
        `[Batch Listing] ${catTitle}`,
        "parallel",
        members,
        roles,
        `Target Etalase: ${listMarketDraft}`,
        prompt,
        {
          initialTargets: isStaged ? [pipelineStages[0].member] : members,
          attachments: uploadedCompetitorImages.slice(),
          pipeline:
            pipelineStages.length > 0
              ? {
                  flowName: `Listing ${catTitle}`,
                  kind: "listing",
                  currentStageIdx: 0,
                  stages: pipelineStages,
                  userInput: lines.join(", "),
                  createdAtMs: Date.now(),
                }
              : null,
        }
      );
      listBatchTextDraft = "";
      uploadedCompetitorImages = [];
    } catch (err) {
      hubNotice = "Gagal membagi tugas batch listing: " + String(err);
      bridge.rerender();
    } finally {
      hubBusy = false;
    }
  });

  document.querySelector<HTMLButtonElement>("#bh-export-csv-btn")?.addEventListener("click", () => {
    const header = ["ID", "Kategori", "Judul Listing SEO", "Marketplace", "Harga_IDR", "Link_File_Master", "Deskripsi"];
    const rows = hubState.listings.map((it) =>
      [it.id, it.category, it.title, it.marketplace, it.price, it.assetLink, it.seoDesc]
        .map((cell) => `"${String(cell || "").replace(/"/g, '""')}"`)
        .join(",")
    );
    const csvWithBom = "\uFEFF" + [header.join(","), ...rows].join("\r\n");
    downloadTextFile("mass_upload_listing_gratis.csv", csvWithBom, "text/csv;charset=utf-8");
    hubNotice = "File CSV Mass Upload (kompatibel Excel & Numbers macOS Big Sur) berhasil diunduh!";
    bridge.rerender();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-copy-listing]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const it = hubState.listings.find((x) => x.id === btn.dataset.bhCopyListing);
      if (!it) return;
      const text = `JUDUL:\n${it.title}\n\nHARGA: Rp ${it.price}\nLINK FILE / ASET: ${it.assetLink}\n\nDESKRIPSI:\n${it.seoDesc}`;
      await copyClipboardSafe(text);
      hubNotice = `Paket listing "${it.title}" tersalin ke clipboard!`;
      bridge.rerender();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-open-market]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const snap = bridge.getSnapshot();
      const it = hubState.listings.find((x) => x.id === btn.dataset.bhOpenMarket);
      if (!snap || !it) return;
      const text = `${it.title}\n\n${it.seoDesc}\n\nLink Aset: ${it.assetLink}`;
      await copyClipboardSafe(text);

      const hostHint =
        it.category === "digital"
          ? "lynk.id"
          : it.category === "music"
            ? "beatstars"
            : "shopee";
      const prov = snap.providers.find((p) => p.entryUrl.toLowerCase().indexOf(hostHint) >= 0);
      const acc = prov ? snap.accounts.find((a) => a.providerId === prov.id) : null;
      if (acc) {
        await bridge.closeHubAndFocusAccount(acc.providerId, acc.uuid);
      } else {
        hubNotice =
          "Paket listing sudah disalin ke clipboard! Klik 'Pasang Semua Kanal Gratis' di Tab 1 lalu tambah akun toko terkait agar bisa dibuka langsung di sini.";
        bridge.rerender();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-del-listing]").forEach((btn) => {
    btn.addEventListener("click", () => {
      hubState.listings = hubState.listings.filter((x) => x.id !== btn.dataset.bhDelListing);
      saveHubState();
      bridge.rerender();
    });
  });

  /* ---- TAB 5 EVENTS: AUTO-POST MULTI-CHANNEL ---- */
  document.querySelector<HTMLInputElement>("#bh-post-title")?.addEventListener("input", (e) => {
    postTitleDraft = (e.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLTextAreaElement>("#bh-post-caption")?.addEventListener("input", (e) => {
    postCaptionDraft = (e.target as HTMLTextAreaElement).value;
  });
  document.querySelector<HTMLInputElement>("#bh-post-tags")?.addEventListener("input", (e) => {
    postHashtagsDraft = (e.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLInputElement>("#bh-post-sched")?.addEventListener("input", (e) => {
    postScheduleDraft = (e.target as HTMLInputElement).value;
  });
  document.querySelectorAll<HTMLInputElement>("[data-bh-post-ch]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const k = cb.dataset.bhPostCh;
      if (k) postChannelsDraft[k] = cb.checked;
    });
  });

  document.querySelector<HTMLButtonElement>("#bh-ai-caption-btn")?.addEventListener("click", async () => {
    const snap = bridge.getSnapshot();
    if (!snap) return;
    const topic = postTitleDraft.trim() || "Konten Video Baru";
    const writers = getSortedPoolAccounts(snap, "muse_text");
    if (writers.length === 0) {
      hubNotice = "Tambahkan minimal 1 akun Muse terlebih dahulu.";
      bridge.rerender();
      return;
    }
    const acc = writers[0];
    await bridge.closeHubAndFocusAccount(acc.providerId, acc.uuid);
    const next = await invoke<ManagerSnapshot>("send_direct_message", {
      providerId: acc.providerId,
      uuid: acc.uuid,
      content: `Buatkan paket caption & hashtag viral siap copy-paste untuk topik "${topic}" yang disesuaikan khusus untuk 4 kanal: (1) YouTube Shorts/Video SEO, (2) Facebook Reels/FB Pro, (3) Instagram Reels, dan (4) TikTok / Shopee Video.`,
    });
    bridge.applySnapshot(next);
  });

  document.querySelector<HTMLButtonElement>("#bh-add-post-btn")?.addEventListener("click", () => {
    const title = postTitleDraft.trim();
    if (!title) {
      hubNotice = "Masukkan judul konten terlebih dahulu.";
      bridge.rerender();
      return;
    }
    const chosen = Object.keys(postChannelsDraft).filter((k) => postChannelsDraft[k]);
    if (chosen.length === 0) {
      hubNotice = "Centang minimal 1 kanal sosial media.";
      bridge.rerender();
      return;
    }
    hubState.posts.unshift({
      id: "PST-" + Date.now(),
      title,
      caption: postCaptionDraft.trim() || title,
      hashtags: postHashtagsDraft.trim(),
      scheduleNote: postScheduleDraft.trim() || "Terjadwal",
      channels: chosen,
      status: "queued",
    });
    postTitleDraft = "";
    postCaptionDraft = "";
    saveHubState();
    hubNotice = "Konten berhasil dimasukkan ke antrean Auto-Post lintas kanal!";
    bridge.rerender();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-launch-post]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const snap = bridge.getSnapshot();
      const post = hubState.posts.find((p) => p.id === btn.dataset.bhLaunchPost);
      const ch = btn.dataset.bhLaunchCh || "";
      if (!snap || !post) return;

      const fullCopy = `${post.title}\n\n${post.caption}\n\n${post.hashtags}`.trim();
      await copyClipboardSafe(fullCopy);

      const hostMap: Record<string, string> = {
        YTStudio: "studio.youtube.com",
        "FB-IG": "business.facebook.com",
        TikTok: "tiktok.com",
        Shopee: "shopee.co.id",
      };
      const targetHost = hostMap[ch] || ch.toLowerCase();
      const prov = snap.providers.find((p) => p.entryUrl.toLowerCase().indexOf(targetHost) >= 0);
      const acc = prov ? snap.accounts.find((a) => a.providerId === prov.id) : null;

      if (acc) {
        await bridge.closeHubAndFocusAccount(acc.providerId, acc.uuid);
      } else {
        hubNotice = `Judul + Caption + Hashtag sudah tersalin ke clipboard! Tambahkan akun di kanal "${ch}" pada sidebar kiri (atau klik Pasang Semua Kanal Gratis di Tab 1) agar terbuka otomatis.`;
        bridge.rerender();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-mark-posted]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const post = hubState.posts.find((p) => p.id === btn.dataset.bhMarkPosted);
      if (!post) return;
      post.status = post.status === "posted" ? "queued" : "posted";
      saveHubState();
      bridge.rerender();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-bh-del-post]").forEach((btn) => {
    btn.addEventListener("click", () => {
      hubState.posts = hubState.posts.filter((p) => p.id !== btn.dataset.bhDelPost);
      saveHubState();
      bridge.rerender();
    });
  });
}
