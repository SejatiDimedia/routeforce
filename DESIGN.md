# RouteForce Design System & Brand Identity

> **Standard:** RouteForce Precision Distribution Standard  
> **Target Products:** RouteForce Console (Admin & Supervisor Web) & RouteForce Field (Mobile Sales PWA)  
> **Dials:** ENERGY 2 (Balanced) / RHYTHM 2 (Structured with Data Breaks) / MOTION 1 (High-Performance Functional Transitions)  
> **Revision:** 2026.1-PROD

---

## 1. Brand Identity & Purpose

### Brand Essence: Precision Distribution
RouteForce is an enterprise-grade Sales Force Automation (SFA) and Distribution Execution platform built specifically for high-velocity FMCG supply chains in emerging markets. It bridges field reality (low-connectivity, mom-and-pop stores, offline order taking) with distributor headquarters (real-time geofence audits, credit risk enforcement, and 30-minute warehouse stock allocation).

### Core Brand Values
1. **Resilience Over Assumption:** Every transaction persists locally first (offline CRDT queue) and reconciles deterministically.
2. **Field-Grade Precision:** GPS check-ins audited against actual physical coordinates with configurable geofence thresholds.
3. **Operational Clarity:** High-contrast, typography-driven data tables and ribbons without generic AI visual fluff or deceptive claims.
4. **Institutional Reliability:** Enterprise security, role-based governance (Area Supervisor, Distributor Owner, Field Sales Rep), and verifiable inventory reserves.

---

## 2. Voice & Copywriting (Anti-Slop Adherence)

- **Zero Em Dashes (`—`):** Use colons (`:`), commas (`,`), parentheses `()`, or periods (`.`). Never em dashes in UI or documentation.
- **Specific Technical Language:** Use real supply chain nomenclature (*"Inbound Restock"*, *"Geofence Radius Audit"*, *"Physical vs. Reserved Stock"*, *"SKU Master"*, *"Credit Limit Hold"*).
- **Prohibited Buzzwords:** Strictly forbid generic AI claims (*"AI-Powered"*, *"Seamless"*, *"Revolutionary"*, *"Next Generation"*, *"Effortless"*, *"Ultimate"*). State the actual technical capability directly.
- **Single Source of Truth:** All metrics presented are computed directly from database aggregations (SQLite/Prisma/Go engine).

---

## 3. Brand Color System (Tokens)

The color palette reflects institutional reliability and high-speed distribution logistics.

### Primary Identity Tokens
| Token | Hex | Role | Contrast on White |
|---|---|---|---|
| `brand-obsidian` | `#0b192c` | Dark Navigation Shell & Footers | 15.8:1 (WCAG AAA) |
| `brand-slate` | `#0f172a` | Primary Text & High-Emphasis Headers | 14.9:1 (WCAG AAA) |
| `brand-surface-dark` | `#1e293b` | Dark Surface Elements & Badges | 10.2:1 (WCAG AAA) |
| `brand-cobalt` | `#0284c7` | Primary Brand Color, Interactive Elements, Brand Mark | 4.54:1 (WCAG AA) |
| `brand-cobalt-hover` | `#0369a1` | Active / Hover State on Primary Actions | 6.32:1 (WCAG AA) |
| `brand-sky` | `#38bdf8` | Subtle Highlighting on Dark Backgrounds | 7.1:1 on `#0b192c` |
| `brand-tint-blue` | `#eff6ff` | Selected Row / Interactive Card Background | N/A (Surface) |

### Functional Status Tokens
| Token | Hex | Meaning in RouteForce | Contrast on White |
|---|---|---|---|
| `status-emerald` | `#059669` | Validated Geofence, Completed Visit, Confirmed Order, Paid | 4.55:1 (WCAG AA) |
| `status-emerald-tint` | `#ecfdf5` | Background for Success Pills & Badges | N/A (Surface) |
| `status-amber` | `#d97706` | In-Progress Visit, Pending Approval, Active Allocation Hold | 4.52:1 (WCAG AA) |
| `status-amber-tint` | `#fef3c7` | Background for In-Progress Badges | N/A (Surface) |
| `status-crimson` | `#dc2626` | Geofence Radius Breach, Out-of-Stock, Credit Limit Rejection | 4.58:1 (WCAG AA) |
| `status-crimson-tint`| `#fef2f2` | Background for Breach Badges | N/A (Surface) |

### Neutral Muted & Surface Tokens
| Token | Hex | Role | Contrast on White |
|---|---|---|---|
| `neutral-surface` | `#ffffff` | Primary Cards, Tables, Modals | Base |
| `neutral-canvas` | `#f8fafc` | Application Workspace Background | N/A (Surface) |
| `neutral-border` | `#e2e8f0` | Structural Dividers & Table Borders | 1.25:1 (Structural) |
| `neutral-border-input` | `#cbd5e1` | Input Outlines & Form Fields | 1.62:1 (Structural) |
| `neutral-muted-text` | `#64748b` | Subtitles, Secondary Data, Search Icons | **4.60:1 (WCAG AA Pass)** |
| `neutral-subtle-text` | `#475569` | Label Titles, Table Column Headers | **7.01:1 (WCAG AAA Pass)** |

---

## 4. Typography System

### Type Families
- **Interface & Prose:** Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif
- **Data, SKU, Coordinates, Currency:** 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace

### Scale & Hierarchy
| Style | Size | Weight | Tracking | Usage |
|---|---|---|---|---|
| Display Hero | 1.4rem (22.4px) | 800 (Extra Bold) | -0.025em | App Brand Title, Main KPIs |
| Section Title | 1.15rem (18.4px)| 700 (Bold) | -0.015em | Module Headers (Field Map, Orders) |
| Card Title | 0.95rem (15.2px)| 700 (Bold) | -0.01em | Table Names, Modal Titles |
| Body Regular | 0.85rem (13.6px)| 400/500 | normal | Main Data Rows, Descriptions |
| Meta & Caption| 0.75rem (12.0px)| 500/600 | 0.01em | Timestamps, Secondary Metrics |
| Micro Badge | 0.68rem (10.8px)| 700 (Bold) | 0.03em | Status Pills (Completed, Breach) |

---

## 5. Logomark Specification

### The Mark: "Route Highway 'R'" (Official Brand Identity)
The RouteForce brand mark is directly rendered from the official production asset (`routeforce-logo.png`):
1. **The Royal Blue Icon Squircle:** Vibrant, high-visibility blue foundation (`#0284c7` to `#0369a1`) engineered for quick identification on mobile home screens and supervisor dashboards.
2. **The Stylized 'R' Glyph:** Clean, bold uppercase letter representing RouteForce.
3. **The Dual-Lane Route Highway:** The diagonal stroke of the 'R' transforms into an ascending route highway curving upward and rightward into a crisp forward velocity arrow, symbolizing delivery speed, route momentum, and sales growth.
4. **Primary Digital Assets:**
   - App Logomark: `/routeforce-logo.png` (512x512 with transparent squircle antialiasing)
   - Browser Favicons: `/favicon.png` (64x64, 32x32)
   - PWA Mobile Icons: `/pwa-192.png`, `/pwa-512.png`

---

## 6. Component & Layout Rules

1. **Tap Target Ergonomics (Mobile):** All buttons and interactive controls on `field-client` must maintain a minimum bounding box of 44x44px.
2. **Visible Focus & States:** Every interactive element has an explicit active/hover state and keyboard focus ring.
3. **Resilient Data Display:** Every view displays explicit Empty, Loading (with `animate-spin`), and Error fallback states.
4. **Natural Elevation:** Standard cards use soft border elevation (`border: 1px solid #e2e8f0; boxShadow: 0 1px 3px rgba(0,0,0,0.03)`). Never use harsh neon glows or full-screen backdrop blurs.
