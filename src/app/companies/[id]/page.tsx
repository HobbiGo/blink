
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Company = {
  id: string;
  company_name: string;
  logo_url: string | null;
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
};

type CompanyForm = {
  company_name: string;
  logo_url: string;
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
  logo_url: "",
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
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
}) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-60`}
      />
    </div>
  );
}

export default function CompanyProfilePage() {
  const params = useParams<{ id: string }>();
  const companyId = params.id;

  const [company, setCompany] = useState<Company | null>(null);
  const [form, setForm] = useState<CompanyForm>(emptyForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const canEdit =
    company?.role === "owner" || company?.role === "admin";

  const loadCompany = useCallback(async () => {
    if (!companyId) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to load company profile."
        );
      }

      const currentCompany: Company = data.company;

      setCompany(currentCompany);

      setForm({
        company_name: currentCompany.company_name || "",
        logo_url: currentCompany.logo_url || "",
        legal_name: currentCompany.legal_name || "",
        description: currentCompany.description || "",
        industry: currentCompany.industry || "",
        company_size: currentCompany.company_size || "",
        founded_year: currentCompany.founded_year
          ? String(currentCompany.founded_year)
          : "",
        registration_number:
          currentCompany.registration_number || "",
        email: currentCompany.email || "",
        phone: currentCompany.phone || "",
        website: currentCompany.website || "",
        country: currentCompany.country || "",
        state: currentCompany.state || "",
        city: currentCompany.city || "",
        business_address:
          currentCompany.business_address || "",
        postal_code: currentCompany.postal_code || "",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load company profile."
      );
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadCompany();
  }, [loadCompany]);

  function updateField(
    field: keyof CompanyForm,
    value: string
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
    setError("");
    setMessage("");
  }

  function cancelEditing() {
    if (!company) return;

    setForm({
      company_name: company.company_name || "",
      logo_url: company.logo_url || "",
      legal_name: company.legal_name || "",
      description: company.description || "",
      industry: company.industry || "",
      company_size: company.company_size || "",
      founded_year: company.founded_year
        ? String(company.founded_year)
        : "",
      registration_number:
        company.registration_number || "",
      email: company.email || "",
      phone: company.phone || "",
      website: company.website || "",
      country: company.country || "",
      state: company.state || "",
      city: company.city || "",
      business_address: company.business_address || "",
      postal_code: company.postal_code || "",
    });

    setEditing(false);
    setError("");
    setMessage("");
  }

  async function uploadCompanyLogo(file: File) {
    if (!canEdit || !editing) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Company logos must be JPG, PNG, or WebP.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Company logo must be 10 MB or smaller.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const prepareResponse = await fetch("/api/media/upload", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: file.name, mimeType: file.type, sizeBytes: file.size, category: "company" }),
      });
      const prepareData = await prepareResponse.json();
      if (!prepareResponse.ok || !prepareData.success || !prepareData.upload) {
        throw new Error(prepareData.error || "Unable to prepare company logo upload.");
      }
      const putResponse = await fetch(prepareData.upload.uploadUrl, {
        method: "PUT",
        headers: prepareData.upload.headers,
        body: file,
      });
      if (!putResponse.ok) throw new Error("Unable to upload company logo to storage.");
      const completeResponse = await fetch("/api/media/complete", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaId: prepareData.upload.mediaId,
          objectKey: prepareData.upload.objectKey,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          category: "company",
        }),
      });
      const completeData = await completeResponse.json();
      if (!completeResponse.ok || !completeData.success) {
        throw new Error(completeData.error || "Unable to verify company logo upload.");
      }
      updateField("logo_url", completeData.media.public_url || completeData.media.publicUrl || "");
      setMessage("Logo uploaded. Save Changes to apply it to the company profile.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload company logo.");
    } finally {
      setSaving(false);
    }
  }

  async function saveCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!company || !canEdit) return;

    if (!form.company_name.trim()) {
      setError("Company name is required.");
      return;
    }

    if (form.founded_year.trim()) {
      const year = Number(form.founded_year);
      const currentYear = new Date().getFullYear();

      if (
        !Number.isInteger(year) ||
        year < 1800 ||
        year > currentYear
      ) {
        setError("Please enter a valid founded year.");
        return;
      }
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const payload = {
        company_name: form.company_name.trim(),
        logo_url: form.logo_url || null,
        legal_name: form.legal_name,
        description: form.description,
        industry: form.industry,
        company_size: form.company_size,
        founded_year: form.founded_year
          ? Number(form.founded_year)
          : null,
        registration_number: form.registration_number,
        email: form.email,
        phone: form.phone,
        website: form.website,
        country: form.country,
        state: form.state,
        city: form.city,
        business_address: form.business_address,
        postal_code: form.postal_code,
      };

      const response = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to update company profile."
        );
      }

      if (data.company) {
        setCompany(data.company);
      } else {
        await loadCompany();
      }

      setEditing(false);
      setMessage("Company profile updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save company profile."
      );
    } finally {
      setSaving(false);
    }
  }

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
            Loading Company Profile...
          </p>
        </div>
      </main>
    );
  }

  if (!company) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#07111f] px-5 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0c192a] p-7 text-center">
          <div className="text-3xl text-red-400">!</div>
          <h1 className="mt-4 text-xl font-bold">
            Company Profile Unavailable
          </h1>
          <p className="mt-3 text-sm leading-6 text-gray-400">
            {error || "The company could not be found or you do not have access."}
          </p>
          <Link
            href="/companies"
            className="mt-6 inline-block rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500"
          >
            Back to Company Accounts
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#07111f] text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#07111f]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4">
          <Link
            href="/"
            className="text-2xl font-black tracking-tight"
          >
            BLINK<span className="text-blue-400">.</span>
          </Link>

          <nav className="flex flex-wrap items-center justify-end gap-2 text-xs sm:gap-3 sm:text-sm">
            <Link href="/dashboard" className="text-gray-400 transition hover:text-white">Dashboard</Link>
            <Link href="/feed" className="text-gray-400 transition hover:text-white">Feed</Link>
            <Link href="/account" className="text-gray-400 transition hover:text-white">Personal Account</Link>
            <Link href="/companies" className="text-gray-400 transition hover:text-white">Companies</Link>
            <Link href="/invitations" className="text-gray-400 transition hover:text-white">Invitations</Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-9">
        <div className="mb-7">
          <Link
            href="/companies"
            className="text-sm text-blue-400 transition hover:text-blue-300"
          >
            ← Back to Company Accounts
          </Link>

          <p className="mt-7 text-xs font-semibold tracking-[0.3em] text-blue-400">
            BUSINESS IDENTITY
          </p>

          <h1 className="mt-3 text-3xl font-bold md:text-4xl">
            Company Profile
          </h1>

          <p className="mt-3 text-sm leading-6 text-gray-400">
            View and manage your company information across the
            BLINK ecosystem.
          </p>
        </div>

        {/* COMPANY HEADER */}
        <section className="mb-6 overflow-hidden rounded-2xl border border-white/10 bg-[#0c192a]">
          <div className="h-32 bg-gradient-to-r from-blue-950 via-blue-800/50 to-cyan-900/40 md:h-44" />

          <div className="px-5 pb-6 md:px-8">
            <div className="-mt-12 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex items-end gap-4">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-[#0c192a] bg-blue-600 text-2xl font-bold text-white shadow-xl">
                  {form.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.logo_url} alt={company.company_name + " logo"} className="h-full w-full object-cover" />
                  ) : (
                    initials(company.company_name)
                  )}
                </div>

                {canEdit && editing && (
                  <label className="mb-1 cursor-pointer rounded-xl border border-blue-400/30 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-500/20">
                    Upload Logo
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={saving}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) uploadCompanyLogo(file);
                      }}
                    />
                  </label>
                )}

                <div className="min-w-0 pb-1">
                  <h2 className="truncate text-xl font-bold md:text-2xl">
                    {company.company_name}
                  </h2>
                  <p className="mt-1 text-sm text-gray-400">
                    {company.industry || "Business organization"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-green-500/20 bg-green-500/10 px-3 py-1.5 text-xs font-semibold capitalize text-green-400">
                  {company.status}
                </span>

                <span className="rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold capitalize text-blue-300">
                  {company.verification_status}
                </span>
              </div>
            </div>

            <p className="mt-5 max-w-3xl text-sm leading-7 text-gray-400">
              {company.description ||
                "This company has not added a description yet."}
            </p>
          </div>
        </section>

        {/* ACCESS AND ACTIONS */}
        <section className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#0c192a] p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold tracking-widest text-gray-500">
              YOUR COMPANY ACCESS
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold capitalize text-blue-300">
                {company.role}
              </span>
              <span className="text-xs text-gray-500">
                Membership: {company.membership_status}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <Link
                href={`/companies/${companyId}/members`}
                className="rounded-xl border border-cyan-300/25 bg-cyan-300/10 px-5 py-3 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/20"
              >
                Manage Members
              </Link>
            )}
            {canEdit && !editing && (
              <button
                type="button"
                onClick={() => {
                  setEditing(true);
                  setError("");
                  setMessage("");
                }}
                className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
              >
                Edit Company Profile
              </button>
            )}
          </div>

          {!canEdit && (
            <span className="text-xs text-gray-500">
              View-only access
            </span>
          )}
        </section>

        {message && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-300"
          >
            {message}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={saveCompany} className="space-y-6">
          {/* BASIC INFORMATION */}
          <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-5 md:p-7">
            <div className="mb-6">
              <p className="text-xs font-semibold tracking-widest text-blue-400">
                COMPANY INFORMATION
              </p>
              <h2 className="mt-2 text-lg font-semibold">
                Basic Information
              </h2>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Company Name *"
                value={form.company_name}
                onChange={(value) =>
                  updateField("company_name", value)
                }
                disabled={!editing}
              />

              <Field
                label="Legal Name"
                value={form.legal_name}
                onChange={(value) =>
                  updateField("legal_name", value)
                }
                disabled={!editing}
              />

              <Field
                label="Industry"
                value={form.industry}
                onChange={(value) =>
                  updateField("industry", value)
                }
                disabled={!editing}
              />

              <Field
                label="Company Size"
                value={form.company_size}
                onChange={(value) =>
                  updateField("company_size", value)
                }
                placeholder="e.g. 11-50 employees"
                disabled={!editing}
              />

              <Field
                label="Founded Year"
                type="number"
                value={form.founded_year}
                onChange={(value) =>
                  updateField("founded_year", value)
                }
                disabled={!editing}
              />

              <Field
                label="Company Slug"
                value={company.slug}
                onChange={() => {}}
                disabled
              />

              {canEdit && (
                <div className="md:col-span-2">
                  <Field
                    label="Registration Number"
                    value={form.registration_number}
                    onChange={(value) =>
                      updateField("registration_number", value)
                    }
                    disabled={!editing}
                  />
                  <p className="mt-2 text-xs text-gray-500">
                    Treat registration details as confidential
                    business information.
                  </p>
                </div>
              )}

              <div className="md:col-span-2">
                <label className={labelClass}>
                  Company Description
                </label>
                <textarea
                  value={form.description}
                  onChange={(event) =>
                    updateField("description", event.target.value)
                  }
                  disabled={!editing}
                  rows={5}
                  className={`${inputClass} resize-y disabled:cursor-not-allowed disabled:opacity-60`}
                  placeholder="Describe your company and business activities..."
                />
              </div>
            </div>
          </section>

          {/* CONTACT INFORMATION */}
          <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-5 md:p-7">
            <div className="mb-6">
              <p className="text-xs font-semibold tracking-widest text-blue-400">
                BUSINESS CONTACT
              </p>
              <h2 className="mt-2 text-lg font-semibold">
                Contact Information
              </h2>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Business Email"
                type="email"
                value={form.email}
                onChange={(value) =>
                  updateField("email", value)
                }
                disabled={!editing}
              />

              <Field
                label="Phone Number"
                type="tel"
                value={form.phone}
                onChange={(value) =>
                  updateField("phone", value)
                }
                disabled={!editing}
              />

              <div className="md:col-span-2">
                <Field
                  label="Website"
                  type="url"
                  value={form.website}
                  onChange={(value) =>
                    updateField("website", value)
                  }
                  placeholder="https://example.com"
                  disabled={!editing}
                />
              </div>
            </div>
          </section>

          {/* LOCATION */}
          <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-5 md:p-7">
            <div className="mb-6">
              <p className="text-xs font-semibold tracking-widest text-blue-400">
                BUSINESS LOCATION
              </p>
              <h2 className="mt-2 text-lg font-semibold">
                Address Information
              </h2>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Country"
                value={form.country}
                onChange={(value) =>
                  updateField("country", value)
                }
                disabled={!editing}
              />

              <Field
                label="State / Province"
                value={form.state}
                onChange={(value) =>
                  updateField("state", value)
                }
                disabled={!editing}
              />

              <Field
                label="City"
                value={form.city}
                onChange={(value) =>
                  updateField("city", value)
                }
                disabled={!editing}
              />

              <Field
                label="Postal Code"
                value={form.postal_code}
                onChange={(value) =>
                  updateField("postal_code", value)
                }
                disabled={!editing}
              />

              <div className="md:col-span-2">
                <label className={labelClass}>
                  Business Address
                </label>
                <textarea
                  value={form.business_address}
                  onChange={(event) =>
                    updateField(
                      "business_address",
                      event.target.value
                    )
                  }
                  disabled={!editing}
                  rows={3}
                  className={`${inputClass} resize-y disabled:cursor-not-allowed disabled:opacity-60`}
                />
              </div>
            </div>
          </section>

          {/* COMPANY METADATA */}
          <section className="rounded-2xl border border-white/10 bg-[#0c192a] p-5 md:p-7">
            <p className="text-xs font-semibold tracking-widest text-blue-400">
              COMPANY DETAILS
            </p>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="text-xs text-gray-500">
                  Company ID
                </p>
                <p className="mt-2 break-all text-sm text-gray-300">
                  {company.id}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">
                  Account Role
                </p>
                <p className="mt-2 text-sm capitalize text-gray-300">
                  {company.role}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">
                  Created At
                </p>
                <p className="mt-2 text-sm text-gray-300">
                  {new Date(company.created_at).toLocaleDateString(
                    "en-US",
                    {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    }
                  )}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">
                  Verification Status
                </p>
                <p className="mt-2 text-sm capitalize text-gray-300">
                  {company.verification_status}
                </p>
              </div>
            </div>
          </section>

          {editing && canEdit && (
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={cancelEditing}
                disabled={saving}
                className="rounded-xl border border-white/10 px-6 py-3 text-sm font-semibold text-gray-300 transition hover:bg-white/5 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-blue-600 px-7 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving Changes..." : "Save Changes"}
              </button>
            </div>
          )}
        </form>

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
