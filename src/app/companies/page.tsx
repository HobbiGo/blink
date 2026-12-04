
"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import CompanyMembersPanel from "@/components/CompanyMembersPanel";

type Company = {
  id: string;
  company_name: string;
  legal_name: string | null;
  slug: string;
  description: string | null;
  industry: string | null;
  company_size: string | null;
  founded_year: number | null;
  registration_number: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  business_address: string | null;
  postal_code: string | null;
  verification_status: string;
  status: string;
  created_at: string;
  role: string;
  membership_status: string;
  is_active: boolean;
};

type CompanyForm = {
  company_name: string;
  legal_name: string;
  description: string;
  industry: string;
  company_size: string;
  founded_year: string;
  registration_number: string;
  email: string;
  phone: string;
  website: string;
  country: string;
  state: string;
  city: string;
  business_address: string;
  postal_code: string;
};

const emptyForm: CompanyForm = {
  company_name: "",
  legal_name: "",
  description: "",
  industry: "",
  company_size: "",
  founded_year: "",
  registration_number: "",
  email: "",
  phone: "",
  website: "",
  country: "",
  state: "",
  city: "",
  business_address: "",
  postal_code: "",
};

const inputClass =
  "w-full rounded-xl border border-white/10 bg-[#0b1728] px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-600 focus:border-blue-500";

const labelClass =
  "mb-2 block text-sm font-medium text-gray-300";

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  required = false,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
}) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <input
        className={inputClass}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        maxLength={maxLength}
      />
    </div>
  );
}

export default function CompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [form, setForm] = useState<CompanyForm>(emptyForm);

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [switching, setSwitching] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadCompanies = useCallback(async () => {
    try {
      setError("");

      const response = await fetch("/api/companies", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            (response.status === 401
              ? "Please sign in to access Company Accounts."
              : "Unable to load your companies.")
        );
      }

      setCompanies(data.companies || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load companies."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  function updateField(
    field: keyof CompanyForm,
    value: string
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    setMessage("");
    setError("");
  }

  async function createCompany(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!form.company_name.trim()) {
      setError("Company name is required.");
      return;
    }

    setCreating(true);
    setError("");
    setMessage("");

    try {
      const payload = {
        ...form,
        company_name: form.company_name.trim(),
        founded_year: form.founded_year
          ? Number(form.founded_year)
          : null,
      };

      const response = await fetch("/api/companies", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to create company."
        );
      }

      setForm(emptyForm);
      setShowForm(false);

      await loadCompanies();

      setMessage(
        "Company created successfully. Your account is now switched to the new Company Account."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create company."
      );
    } finally {
      setCreating(false);
    }
  }

  async function switchToCompany(companyId: string) {
    setSwitching(companyId);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/account/switch", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "company",
          companyId,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to switch Company Account."
        );
      }

      await loadCompanies();

      setMessage("Company Account switched successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to switch account."
      );
    } finally {
      setSwitching("");
    }
  }

  async function switchToPersonal() {
    setSwitching("personal");
    setError("");

    try {
      const response = await fetch("/api/account/switch", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "personal",
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error ||
            "Unable to switch to Personal Account."
        );
      }

      window.location.assign("/account");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to switch account."
      );
      setSwitching("");
    }
  }

  const activeCompany = companies.find(
    (company) => company.is_active
  );

  const initials = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "CO";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#07111f] text-white">
        <div className="text-center">
          <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <p className="text-sm text-gray-400">
            Loading your Company Accounts...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#07111f] text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#07111f]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4">
          <Link
            href="/"
            className="text-2xl font-black tracking-tight"
          >
            BLINK<span className="text-blue-400">.</span>
          </Link>

          <nav className="flex flex-wrap items-center justify-end gap-2 text-xs sm:gap-4 sm:text-sm">
            <Link href="/dashboard" className="text-sm text-gray-400 transition hover:text-white">Dashboard</Link>
            <Link href="/feed" className="text-gray-400 transition hover:text-white">Feed</Link>
            <Link href="/account" className="text-gray-400 transition hover:text-white">Personal Account</Link>
            <Link href="/invitations" className="text-gray-400 transition hover:text-white">Invitations</Link>

            <span className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-300 sm:text-sm">
              Company Accounts
            </span>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10">
        <div className="mb-9">
          <p className="text-xs font-semibold tracking-[0.3em] text-blue-400">
            ACCOUNT MANAGEMENT
          </p>

          <h1 className="mt-3 text-3xl font-bold md:text-4xl">
            Company Accounts
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-400">
            Manage your business identity, company information,
            memberships, and access across the BLINK ecosystem.
          </p>
        </div>

        {/* ACCOUNT SWITCH */}
        <section className="mb-8 rounded-2xl border border-blue-500/20 bg-[#0c192a] p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold tracking-widest text-gray-500">
                ACCOUNT SWITCHING
              </p>

              <h2 className="mt-2 text-lg font-semibold">
                Personal and Company Accounts
              </h2>

              <p className="mt-1 text-sm text-gray-400">
                Switch between your personal identity and an
                authorized company identity.
              </p>
            </div>

            <button
              type="button"
              onClick={switchToPersonal}
              disabled={Boolean(switching)}
              className="rounded-xl border border-white/10 px-5 py-3 text-sm font-semibold text-gray-200 transition hover:border-blue-400 hover:bg-blue-500/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {switching === "personal"
                ? "Switching..."
                : "↗ Personal Account"}
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-xs text-blue-300">
              Company Workspace
            </span>

            {activeCompany ? (
              <span className="text-xs text-green-400">
                Active: {activeCompany.company_name}
              </span>
            ) : (
              <span className="text-xs text-gray-500">
                No active company selected.
              </span>
            )}
          </div>
        </section>

        {/* SUMMARY */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-5">
            <p className="text-xs font-semibold tracking-widest text-gray-500">
              TOTAL COMPANIES
            </p>
            <p className="mt-4 text-3xl font-bold">
              {companies.length}
            </p>
            <p className="mt-2 text-xs text-gray-500">
              Companies you can access.
            </p>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-5">
            <p className="text-xs font-semibold tracking-widest text-gray-500">
              ACTIVE COMPANY
            </p>
            <p className="mt-4 truncate text-lg font-bold">
              {activeCompany?.company_name || "Not selected"}
            </p>
            <p className="mt-2 text-xs text-gray-500">
              Your currently selected company.
            </p>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-5 sm:col-span-2 lg:col-span-1">
            <p className="text-xs font-semibold tracking-widest text-gray-500">
              MEMBERSHIPS
            </p>
            <p className="mt-4 text-3xl font-bold">
              {companies.filter(
                (company) =>
                  company.membership_status === "active"
              ).length}
            </p>
            <p className="mt-2 text-xs text-gray-500">
              Active company memberships.
            </p>
          </section>
        </div>

        {/* MAIN CONTENT */}
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <aside className="space-y-5">
            <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-6">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-blue-500/40 bg-blue-500/15 text-2xl font-bold text-blue-300">
                  {activeCompany
                    ? initials(activeCompany.company_name)
                    : "CO"}
                </div>

                <h2 className="mt-4 text-lg font-semibold">
                  {activeCompany?.company_name || "Your Company"}
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  {activeCompany?.legal_name || "Company identity"}
                </p>

                <p className="mt-3 text-sm text-gray-400">
                  {activeCompany?.industry || "Business organization"}
                </p>
              </div>

              <div className="my-6 border-t border-white/10" />

              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Company ID</span>
                  <span className="text-gray-300">
                    {activeCompany
                      ? activeCompany.id.slice(0, 8).toUpperCase()
                      : "—"}
                  </span>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Your Role</span>
                  <span className="capitalize text-blue-300">
                    {activeCompany?.role || "—"}
                  </span>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Verification</span>
                  <span className="capitalize text-gray-300">
                    {activeCompany?.verification_status || "—"}
                  </span>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Location</span>
                  <span className="max-w-[150px] text-right text-gray-300">
                    {activeCompany
                      ? [
                          activeCompany.city,
                          activeCompany.country,
                        ]
                          .filter(Boolean)
                          .join(", ") || "Not set"
                      : "Not set"}
                  </span>
                </div>
              </div>

              {activeCompany && (
                <Link
                  href={`/companies/${activeCompany.id}`}
                  className="mt-6 block rounded-xl bg-blue-600 px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-blue-500"
                >
                  View Company Profile
                </Link>
              )}
            </section>

            <section className="rounded-2xl border border-blue-500/30 bg-[#0c192a] p-5">
              <h2 className="text-sm font-semibold text-white">
                Company Identity
              </h2>

              <p className="mt-3 text-xs leading-5 text-gray-400">
                Your Company Account represents your business
                identity across the BLINK global business ecosystem.
              </p>

              <p className="mt-3 text-xs leading-5 text-gray-500">
                Company access is determined by your active
                membership and assigned role.
              </p>
            </section>
          </aside>

          <div className="space-y-6">
            {/* COMPANY LIST */}
            <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-5 md:p-7">
              <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-lg font-semibold">
                    My Companies
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Companies you own or are a member of.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowForm((current) => !current);
                    setError("");
                    setMessage("");
                  }}
                  className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
                >
                  {showForm ? "Close Form" : "+ Create Company"}
                </button>
              </div>

              {companies.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-[#0b1728] px-5 py-10 text-center">
                  <div className="text-3xl text-blue-400">◇</div>

                  <h3 className="mt-4 font-semibold">
                    No Company Accounts Yet
                  </h3>

                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-500">
                    Create your first company to establish a
                    business identity on BLINK.
                  </p>

                  <button
                    type="button"
                    onClick={() => setShowForm(true)}
                    className="mt-5 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold hover:bg-blue-500"
                  >
                    Create Your First Company
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {companies.map((company) => (
                    <div
                      key={company.id}
                      className={`rounded-xl border p-4 transition ${
                        company.is_active
                          ? "border-blue-500/40 bg-blue-500/5"
                          : "border-white/10 bg-[#0b1728]"
                      }`}
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-blue-400/20 bg-blue-500/10 font-bold text-blue-300">
                            {initials(company.company_name)}
                          </div>

                          <div className="min-w-0">
                            <h3 className="truncate font-semibold">
                              {company.company_name}
                            </h3>

                            <p className="mt-1 text-xs text-gray-500">
                              {company.industry || "Industry not set"}
                              {" · "}
                              <span className="capitalize">
                                {company.role}
                              </span>
                            </p>

                            <p className="mt-1 text-xs text-gray-600">
                              {company.city || "Location not set"}
                              {company.country
                                ? `, ${company.country}`
                                : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {company.is_active ? (
                            <>
                              <span className="rounded-full border border-green-500/20 bg-green-500/10 px-3 py-1.5 text-[10px] font-semibold text-green-400">
                                ACTIVE
                              </span>

                              <Link
                                href={`/companies/${company.id}`}
                                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
                              >
                                View Company Profile
                              </Link>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                switchToCompany(company.id)
                              }
                              disabled={Boolean(switching)}
                              className="rounded-lg border border-blue-500/30 px-4 py-2 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/10 disabled:opacity-50"
                            >
                              {switching === company.id
                                ? "Switching..."
                                : "Switch Account"}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3 text-[10px] text-gray-500">
                        <span className="rounded-full bg-white/5 px-3 py-1.5 capitalize">
                          {company.verification_status || "unverified"}
                        </span>

                        <span className="rounded-full bg-white/5 px-3 py-1.5 capitalize">
                          {company.membership_status}
                        </span>

                        <span className="rounded-full bg-white/5 px-3 py-1.5">
                          ID: {company.id.slice(0, 8)}
                        </span>
                      </div>

                      <CompanyMembersPanel
                        companyId={company.id}
                        companyName={company.company_name}
                        currentRole={company.role}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* CREATE COMPANY FORM */}
            {showForm && (
              <form
                onSubmit={createCompany}
                className="space-y-6"
              >
                <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-5 md:p-7">
                  <div className="mb-6">
                    <p className="text-xs font-semibold tracking-[0.2em] text-blue-400">
                      NEW BUSINESS IDENTITY
                    </p>

                    <h2 className="mt-2 text-lg font-semibold">
                      Create Company
                    </h2>

                    <p className="mt-1 text-sm text-gray-500">
                      Enter your company&apos;s basic information.
                    </p>
                  </div>

                  <div className="grid gap-5 md:grid-cols-2">
                    <Field
                      label="Company Name *"
                      value={form.company_name}
                      onChange={(value) =>
                        updateField("company_name", value)
                      }
                      placeholder="Your company name"
                      required
                      maxLength={200}
                    />

                    <Field
                      label="Legal Name"
                      value={form.legal_name}
                      onChange={(value) =>
                        updateField("legal_name", value)
                      }
                      placeholder="Registered legal name"
                    />

                    <Field
                      label="Industry"
                      value={form.industry}
                      onChange={(value) =>
                        updateField("industry", value)
                      }
                      placeholder="e.g. Technology"
                    />

                    <div>
                      <label className={labelClass}>
                        Company Size
                      </label>
                      <select
                        className={inputClass}
                        value={form.company_size}
                        onChange={(event) =>
                          updateField(
                            "company_size",
                            event.target.value
                          )
                        }
                      >
                        <option value="">Select company size</option>
                        <option value="1-10">1–10 employees</option>
                        <option value="11-50">11–50 employees</option>
                        <option value="51-200">51–200 employees</option>
                        <option value="201-500">201–500 employees</option>
                        <option value="501-1000">501–1,000 employees</option>
                        <option value="1000+">1,000+ employees</option>
                      </select>
                    </div>

                    <Field
                      label="Founded Year"
                      type="number"
                      value={form.founded_year}
                      onChange={(value) =>
                        updateField("founded_year", value)
                      }
                      placeholder="e.g. 2024"
                    />

                    <Field
                      label="Registration Number"
                      value={form.registration_number}
                      onChange={(value) =>
                        updateField("registration_number", value)
                      }
                      placeholder="Business registration number"
                    />

                    <div className="md:col-span-2">
                      <label className={labelClass}>
                        Company Description
                      </label>
                      <textarea
                        className={`${inputClass} min-h-32 resize-y`}
                        value={form.description}
                        onChange={(event) =>
                          updateField(
                            "description",
                            event.target.value
                          )
                        }
                        maxLength={5000}
                        placeholder="Describe your company, activities, and business focus..."
                      />
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-5 md:p-7">
                  <div className="mb-6">
                    <h2 className="text-lg font-semibold">
                      Contact Information
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Company contact and location details.
                    </p>
                  </div>

                  <div className="grid gap-5 md:grid-cols-2">
                    <Field
                      label="Company Email"
                      type="email"
                      value={form.email}
                      onChange={(value) =>
                        updateField("email", value)
                      }
                      placeholder="business@example.com"
                    />

                    <Field
                      label="Phone Number"
                      type="tel"
                      value={form.phone}
                      onChange={(value) =>
                        updateField("phone", value)
                      }
                      placeholder="+62..."
                    />

                    <div className="md:col-span-2">
                      <Field
                        label="Company Website"
                        type="url"
                        value={form.website}
                        onChange={(value) =>
                          updateField("website", value)
                        }
                        placeholder="https://example.com"
                      />
                    </div>

                    <Field
                      label="Country"
                      value={form.country}
                      onChange={(value) =>
                        updateField("country", value)
                      }
                      placeholder="Country"
                    />

                    <Field
                      label="State / Province"
                      value={form.state}
                      onChange={(value) =>
                        updateField("state", value)
                      }
                      placeholder="State or province"
                    />

                    <Field
                      label="City"
                      value={form.city}
                      onChange={(value) =>
                        updateField("city", value)
                      }
                      placeholder="City"
                    />

                    <Field
                      label="Postal Code"
                      value={form.postal_code}
                      onChange={(value) =>
                        updateField("postal_code", value)
                      }
                      placeholder="Postal code"
                    />

                    <div className="md:col-span-2">
                      <label className={labelClass}>
                        Business Address
                      </label>
                      <textarea
                        className={`${inputClass} min-h-24 resize-y`}
                        value={form.business_address}
                        onChange={(event) =>
                          updateField(
                            "business_address",
                            event.target.value
                          )
                        }
                        placeholder="Full business address"
                      />
                    </div>
                  </div>
                </section>

                <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
                  <p className="text-sm font-semibold text-blue-300">
                    Ownership and Account Setup
                  </p>

                  <p className="mt-2 text-xs leading-5 text-gray-400">
                    The account creating this company will become
                    its Owner. After successful creation, the
                    company will automatically become the active
                    Company Account.
                  </p>
                </div>

                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setForm(emptyForm);
                      setError("");
                    }}
                    disabled={creating}
                    className="rounded-xl border border-white/10 px-6 py-3 text-sm font-medium text-gray-300 transition hover:bg-white/5 disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-xl bg-blue-600 px-7 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {creating
                      ? "Creating Company..."
                      : "Create Company"}
                  </button>
                </div>
              </form>
            )}

            {message && (
              <div
                role="status"
                className="rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-300"
              >
                {message}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={loadCompanies}
                className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-300 transition hover:border-blue-400 hover:bg-blue-500/10"
              >
                ↻ Refresh Companies
              </button>
            </div>
          </div>
        </div>

        <footer className="mt-14 border-t border-white/10 py-7 text-center">
          <p className="text-xs text-gray-500">
            BLINK. — Connect Beyond Boundaries.
          </p>
          <p className="mt-2 text-[10px] tracking-widest text-gray-600">
            GLOBAL BUSINESS ECOSYSTEM
          </p>
        </footer>
      </div>
    </main>
  );
}
