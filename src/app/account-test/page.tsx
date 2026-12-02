
"use client";

import { useState } from "react";

type ApiResult = {
  status: number;
  data: unknown;
};

export default function AccountTestPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiResult | null>(null);

  async function testProfile() {
    setLoading(true);
    setResult(null);

    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          full_name: "wen yong han",
          headline: "Building Global Business Connections",
          bio: "Building and connecting businesses through BLINK.",
          country: "Indonesia",
          city: "Bekasi",
          visibility: "public",
        }),
      });

      const data = await response.json();

      setResult({
        status: response.status,
        data,
      });
    } catch (error) {
      setResult({
        status: 0,
        data: {
          error:
            error instanceof Error
              ? error.message
              : "Network error",
        },
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#07111f] text-white px-5 py-12">
      <div className="max-w-xl mx-auto space-y-6">
        <div>
          <p className="text-sm tracking-[0.3em] text-blue-400">
            BLINK ACCOUNT SYSTEM
          </p>

          <h1 className="text-3xl font-bold mt-3">
            Personal Account Test
          </h1>

          <p className="text-gray-400 mt-3">
            Test the Personal Account profile update API
            using your current BLINK login session.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-4">
          <div>
            <p className="text-sm text-gray-400">
              API Endpoint
            </p>
            <p className="font-mono text-sm mt-1">
              PATCH /api/profile
            </p>
          </div>

          <div>
            <p className="text-sm text-gray-400">
              Account
            </p>
            <p className="mt-1">
              Personal Account
            </p>
          </div>

          <button
            onClick={testProfile}
            disabled={loading}
            className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 py-4 font-semibold"
          >
            {loading ? "Testing..." : "Test Profile Update"}
          </button>
        </div>

        {result && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-semibold mb-3">
              API Response
            </h2>

            <p className="text-sm mb-3">
              HTTP Status: {result.status}
            </p>

            <pre className="text-xs whitespace-pre-wrap break-words overflow-auto text-green-300">
              {JSON.stringify(result.data, null, 2)}
            </pre>
          </div>
        )}

        <p className="text-xs text-gray-500">
          Please sign in to BLINK before running this test.
        </p>
      </div>
    </main>
  );
}
