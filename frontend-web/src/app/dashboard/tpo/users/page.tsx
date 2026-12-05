"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { Alert, EmptyState, LoadingBlock, PageHeader } from "@/components/ui";
import { listAdminUsers, type Role } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";

const ROLES: Role[] = ["STUDENT", "TPO", "RECRUITER"];

export default function TpoUsersPage() {
  const [role, setRole] = useState<Role | "">("");
  const users = useAsyncData(() => listAdminUsers(role ? { role } : undefined), [role]);

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Users"
        title="Campus users"
        description="Accounts provisioned from Cognito on first sign-in. Roles come from Cognito groups."
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={users.reload} disabled={users.loading}><Icon name="refresh" size={15} /> Refresh</button>}
      />

      <section className="card card-pad">
        <div className="inline-form">
          <div className="field">
            <label className="label" htmlFor="user-role-filter">Role</label>
            <select id="user-role-filter" className="select" value={role} onChange={(event) => setRole(event.target.value as Role | "")}>
              <option value="">All roles</option>
              {ROLES.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {users.error ? <Alert tone="error" title="Could not load users">{users.error}</Alert> : null}
      {users.loading && !users.data ? <LoadingBlock label="Loading users…" /> : null}

      {users.data && users.data.items.length === 0 && !users.loading ? (
        <EmptyState icon="users" title="No users match" description="Users appear after their first Cognito sign-in." />
      ) : null}

      {users.data && users.data.items.length > 0 ? (
        <div className="card table-wrap">
          <table className="data-table">
            <caption className="visually-hidden">Campus users</caption>
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col">Joined</th>
              </tr>
            </thead>
            <tbody>
              {users.data.items.map((user) => (
                <tr key={user.userId}>
                  <td>
                    <strong>{user.name ?? user.email}</strong>
                    <span className="cell-sub">{user.email}</span>
                  </td>
                  <td><span className="badge badge-neutral">{user.role}</span></td>
                  <td><span className={`badge ${user.status === "ACTIVE" ? "badge-emerald" : "badge-neutral"}`}>{user.status}</span></td>
                  <td>{formatDate(user.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
