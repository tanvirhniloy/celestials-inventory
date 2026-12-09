# Celestials Inventory — The Celestials

A complete, production-ready multi-store inventory, purchasing, sales, invoicing, and decision-support web application built for **The Celestials** using **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, **Recharts**, and **Supabase (PostgreSQL + Auth + RLS + Storage)**.

---

## Key Capabilities

- **4 Strict Role Portals (Backend + RLS Enforced)**: Admin, Stock Manager, Shop Manager, and isolated Supplier Portal.
- **Multi-Store Inventory Ledger**: Real-time Available, Reserved, Damaged, and Incoming stock tracked per store with immutable `stock_movements` history and database transactions.
- **Procurement & Sales Workflows**: Sales Orders -> Stock Reservation -> Branded Invoices -> Delivery Notes -> Credit Notes; Purchase Orders -> Supplier Confirmation -> Partial/Full Stock Receipts -> Payments.
- **Celestials Stock Intelligence**: Data-driven Stockout Prediction, Smart Reorder Recommendations (with one-click Draft PO generation), Dead Stock Detection, Unusual Movement Alerts, and Store Inventory Health Score.
- **Import, Export & PDF**: 7-step CSV/Excel import wizard (templates included in `/templates`), CSV/Excel export on tables and reports, and branded **The Celestials** PDF generation for Sales Orders, Purchase Orders, Invoices, Delivery Notes, and Reports.

---

## 1. Extract the ZIP Archive

```bash
unzip celestials-inventory.zip
cd celestials-inventory
```

---

## 2. Install Dependencies

Ensure Node.js 20+ and npm 10+ are installed:

```bash
npm install
```

---

## 3. Create & Configure a Supabase Project

1. Go to [https://supabase.com](https://supabase.com) and create a new project (e.g. `celestials-inventory`).
2. Wait for the PostgreSQL database to finish provisioning.
3. In the Supabase Dashboard, go to **Project Settings -> API** and copy:
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **anon public key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`)
4. In **Storage**, create two buckets:
   - `product-images` (Public bucket for product & category images)
   - `delivery-documents` (Private bucket for supplier delivery notes/proofs)

---

## 4. Run the SQL Migrations

Run the four SQL migration files in exact numerical order in your **Supabase Dashboard -> SQL Editor** (or via Supabase CLI):

```bash
# Option A: Using Supabase CLI
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

Or paste and execute the files in order inside **Supabase Dashboard -> SQL Editor**:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_functions_and_transactions.sql`
3. `supabase/migrations/003_rls_policies.sql`
4. `supabase/migrations/004_seed_initial_config.sql`
5. `supabase/migrations/005_fix_rls_write_policies.sql`

---

## 5. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase credentials:

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> **Security Note:** Never commit `.env.local` or expose `SUPABASE_SERVICE_ROLE_KEY` in client components.

---

## 6. Create the First Admin Account Securely

Once the database migrations have been executed and `.env.local` is configured:

### Option A: First-Run Secure Bootstrap Screen
1. Start the app locally (`npm run dev`).
2. Visit `http://localhost:3000/login`.
3. If no Admin exists yet in `public.profiles`, the login page presents a **Create First Admin Account** setup card backed by `/api/auth/bootstrap-admin` (which automatically locks itself permanently as soon as the first Admin is created).

### Option B: Via Supabase Auth + SQL Promotion
1. In **Supabase Dashboard -> Authentication -> Users**, click **Add User** and create your admin email and password.
2. Run in **SQL Editor**:
```sql
update public.profiles
   set role = 'admin', full_name = 'System Administrator', is_active = true
 where email = 'admin@thecelestials.com';
```

---

## 7. Run the Application Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

To verify production build locally:

```bash
npm run typecheck
npm run build
npm run start
```

---

## 8. Connect GitHub

```bash
git init
git add .
git commit -m "Initial commit: Celestials Inventory"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/celestials-inventory.git
git push -u origin main
```

---

## 9. Deploy on Vercel

1. Go to [https://vercel.com/new](https://vercel.com/new) and import your `celestials-inventory` GitHub repository.
2. Add the Environment Variables in Vercel **Project Settings -> Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_URL` (set to your production Vercel URL, e.g. `https://celestials-inventory.vercel.app`)
3. Click **Deploy**.
4. In **Supabase Dashboard -> Authentication -> URL Configuration**, add your Vercel URL to **Site URL** and **Redirect URLs** (`https://your-app.vercel.app/**`).

---

## Sample CSV Templates

Ready-to-use import templates are included in `/templates/`:
- `templates/products_template.csv`
- `templates/categories_template.csv`
- `templates/customers_template.csv`
- `templates/suppliers_template.csv`
- `templates/opening_stock_template.csv`
