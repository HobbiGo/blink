"use client";

import { useCallback, useEffect, useState } from "react";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";
import { useRouter } from "next/navigation";

type ConnectPerson = { user_id: number; full_name: string | null; username: string | null };

type Hub = {
  id: string;
  name: string;
  description: string;
  role: string;
  member_count: number;
};

type HubInvitation = {
  id: string;
  hub_id: string;
  hub_name: string;
  inviter_name: string;
  created_at: string;
};

type HubMember = {
  user_id: number;
  role: string;
  display_name: string;
  username: string | null;
};

type OutgoingInvitation = {
  id: string;
  invitee_id: number;
  invitee_name: string;
  username: string | null;
  created_at: string;
};

type Project = {
  id: string;
  name: string;
  description: string;
  status: string;
  task_count: number;
};

type Task = {
  id: string;
  title: string;
  description: string;
  status: "todo" | "in_progress" | "done";
  due_at: string | null;
  assignee_id: number | null;
  assignee_name?: string;
  can_update: boolean;
};

const statusLabel: Record<Task["status"], string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Completed",
};

export default function HubPage() {
  const { t } = useGlobalLanguage();
  const router = useRouter();
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [connections, setConnections] = useState<ConnectPerson[]>([]);
  const [invitations, setInvitations] = useState<HubInvitation[]>([]);
  const [inviteUsername, setInviteUsername] = useState("");
  const [selectedHub, setSelectedHub] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<HubMember[]>([]);
  const [outgoingInvitations, setOutgoingInvitations] = useState<OutgoingInvitation[]>([]);
  const [selectedProject, setSelectedProject] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [hubName, setHubName] = useState("");
  const [hubDescription, setHubDescription] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskAssigneeId, setTaskAssigneeId] = useState("");
  const [taskDueAt, setTaskDueAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const request = useCallback(async (url: string, init?: RequestInit) => {
    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "The request could not be completed.");
    }
    return data;
  }, []);

  const loadInvitations = useCallback(async () => {
    const data = await request("/api/hub?view=invitations");
    setInvitations(Array.isArray(data.invitations) ? data.invitations : []);
  }, [request]);

  const loadHubs = useCallback(async () => {
    const data = await request("/api/hub");
    const rows: Hub[] = Array.isArray(data.hubs) ? data.hubs : [];
    setHubs(rows);
    if (selectedHub && !rows.some((hub) => hub.id === selectedHub)) {
      setSelectedHub("");
      setSelectedProject("");
      setProjects([]);
      setTasks([]);
    }
  }, [request, selectedHub]);

  const loadProjects = useCallback(async () => {
    if (!selectedHub) {
      setProjects([]);
      setMembers([]);
      setOutgoingInvitations([]);
      setSelectedProject("");
      setTasks([]);
      return;
    }
    const data = await request("/api/hub?hubId=" + encodeURIComponent(selectedHub));
    const rows: Project[] = Array.isArray(data.projects) ? data.projects : [];
    setProjects(rows);
    setMembers(Array.isArray(data.members) ? data.members : []);
    setOutgoingInvitations(Array.isArray(data.outgoingInvitations) ? data.outgoingInvitations : []);
    if (selectedProject && !rows.some((project) => project.id === selectedProject)) {
      setSelectedProject("");
      setTasks([]);
    }
  }, [request, selectedHub, selectedProject]);

  const loadTasks = useCallback(async () => {
    if (!selectedProject) {
      setTasks([]);
      return;
    }
    const data = await request("/api/hub?projectId=" + encodeURIComponent(selectedProject));
    setTasks(Array.isArray(data.tasks) ? data.tasks : []);
  }, [request, selectedProject]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const [data, invitationData, connectionData] = await Promise.all([
          request("/api/hub"),
          request("/api/hub?view=invitations"),
          request("/api/connect?view=connections"),
        ]);
        if (!active) return;
        const rows: Hub[] = Array.isArray(data.hubs) ? data.hubs : [];
        setHubs(rows);
        setInvitations(Array.isArray(invitationData.invitations) ? invitationData.invitations : []);
        setConnections(Array.isArray(connectionData.people) ? connectionData.people : []);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Unable to load Hub.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    if (!selectedHub) return;
    loadProjects().catch((err) => setError(err instanceof Error ? err.message : "Unable to load projects."));
  }, [loadProjects, selectedHub]);

  useEffect(() => {
    if (!selectedProject) {
      setTasks([]);
      return;
    }
    loadTasks().catch((err) => setError(err instanceof Error ? err.message : "Unable to load tasks."));
  }, [loadTasks, selectedProject]);

  async function submit(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await request("/api/hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (body.action === "createHub" && data.hub?.id) {
        setSelectedHub(data.hub.id);
        setSelectedProject("");
        setMessage("Workspace created.");
        await loadHubs();
      } else if (body.action === "createProject" && data.project?.id) {
        setProjectName("");
        setProjectDescription("");
        setSelectedProject(data.project.id);
        setMessage("Project created.");
        await loadProjects();
      } else if (body.action === "inviteMember") {
        setInviteUsername("");
        setMessage("Hub invitation sent.");
        await loadInvitations();
      } else if (body.action === "createTask") {
        setTaskTitle("");
        setTaskDescription("");
        setTaskAssigneeId("");
        setTaskDueAt("");
        setMessage("Task added to the project.");
        await loadTasks();
        await loadProjects();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(userId: number) {
    if (!selectedHub) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/api/hub", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "removeMember", hubId: selectedHub, userId }),
      });
      setMessage("Member removed from this workspace.");
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove member.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelInvitation(invitationId: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/api/hub", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancelInvitation", invitationId }),
      });
      setMessage("Hub invitation cancelled.");
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to cancel invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function respondInvitation(invitationId: string, decision: "accept" | "decline") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/api/hub", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "respondInvitation", invitationId, decision }),
      });
      setMessage(decision === "accept" ? "You joined the workspace." : "Invitation declined.");
      await Promise.all([loadInvitations(), loadHubs()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to respond to invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function changeProjectStatus(projectId: string, status: "active" | "on_hold" | "completed") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/api/hub", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "updateProjectStatus", projectId, status }),
      });
      setMessage("Project status updated.");
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update project status.");
    } finally {
      setBusy(false);
    }
  }

  async function changeTaskStatus(taskId: string, status: Task["status"]) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/api/hub", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, status }),
      });
      setMessage("Task status updated.");
      await loadTasks();
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update task.");
    } finally {
      setBusy(false);
    }
  }

  async function leaveHub() {
    if (!selectedHub || selectedHubRole === "owner") return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/api/hub", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "leaveHub", hubId: selectedHub }),
      });
      setMessage("You left this workspace.");
      setSelectedHub("");
      setSelectedProject("");
      await Promise.all([loadHubs(), loadInvitations()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to leave workspace.");
    } finally {
      setBusy(false);
    }
  }

  async function openHubChat() {
    if (!selectedHub) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "createHubConversation", hubId: selectedHub }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to open Hub Chat.");
      router.push("/chat?conversationId=" + encodeURIComponent(data.conversationId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open Hub Chat.");
    } finally {
      setBusy(false);
    }
  }

  const selectedHubName = hubs.find((hub) => hub.id === selectedHub)?.name;
  const selectedHubRole = hubs.find((hub) => hub.id === selectedHub)?.role || "member";
  const selectedProjectName = projects.find((project) => project.id === selectedProject)?.name;

  return (
    <main className="module-page">
      <header className="module-page-header">
        <nav className="module-toolbar"><a href="/dashboard">← Workspace</a><a href="/connect">Connect</a><a href="/circle">Circle</a><a href="/meet">◉ Meet</a></nav>
        <span>BLIN9 COLLABORATION WORKSPACE</span>
        <h1>{t("hub")}<span>.</span></h1>
        <p>Organize teams, projects, and tasks in one shared workspace.</p>
      </header>

      <section className="module-panel">
        <h2>Create workspace</h2>
        <p>Start a shared space for a team, business initiative, or project group.</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          void submit({ action: "createHub", name: hubName, description: hubDescription });
        }}>
          <input
            aria-label="Workspace name"
            placeholder="Workspace name"
            value={hubName}
            onChange={(event) => setHubName(event.target.value)}
            minLength={3}
            maxLength={120}
            required
          />
          <textarea
            aria-label="Workspace description"
            placeholder="Workspace purpose (optional)"
            value={hubDescription}
            onChange={(event) => setHubDescription(event.target.value)}
            maxLength={2000}
          />
          <button disabled={busy}>Create Hub</button>
        </form>
      </section>

      <section className="module-panel">
        <div className="module-toolbar">
          <div>
            <h2>Incoming invitations</h2>
            <p>Invitations are sent to your BLIN9 user account, regardless of active account type.</p>
          </div>
          <span className="module-chip">{invitations.length} pending</span>
        </div>
        {invitations.length === 0 ? <p>No pending Hub invitations.</p> : invitations.map((invitation) => (
          <article className="module-list-item" key={invitation.id}>
            <div>
              <h3>{invitation.hub_name}</h3>
              <p>Invited by {invitation.inviter_name}</p>
              <small>{new Date(invitation.created_at).toLocaleString()}</small>
            </div>
            <div className="module-toolbar">
              <button type="button" disabled={busy} onClick={() => void respondInvitation(invitation.id, "accept")}>Accept</button>
              <button type="button" className="module-chip" disabled={busy} onClick={() => void respondInvitation(invitation.id, "decline")}>Decline</button>
            </div>
          </article>
        ))}
      </section>

      <section className="module-panel">
        <div className="module-toolbar">
          <div>
            <h2>Your workspaces</h2>
            <p>Select a workspace to manage its projects.</p>
          </div>
          <span className="module-chip">{hubs.length} workspaces</span>
        </div>
        {loading ? <p>Loading workspaces…</p> : hubs.length === 0 ? (
          <p>No workspaces yet. Create one to get started.</p>
        ) : (
          <div className="module-toolbar">
            {hubs.map((hub) => (
              <button
                type="button"
                className="module-chip"
                key={hub.id}
                aria-pressed={selectedHub === hub.id}
                onClick={() => {
                  setSelectedHub(hub.id);
                  setSelectedProject("");
                  setMessage("");
                  setError("");
                }}
              >
                {hub.name} · {hub.member_count} members
              </button>
            ))}
          </div>
        )}
      </section>

      {selectedHub && (
        <section className="module-panel">
          <div className="module-toolbar">
            <div>
              <span className="module-chip">WORKSPACE</span>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2>{selectedHubName || "Selected workspace"}</h2>
                <div className="module-toolbar">
                  <button type="button" className="module-chip" disabled={busy} onClick={() => void openHubChat()}>Open Hub Chat</button>
                  {selectedHubRole !== "owner" && <button type="button" className="module-chip" disabled={busy} onClick={() => void leaveHub()}>Leave workspace</button>}
                </div>
              </div>
            </div>
            <button type="button" className="module-chip" onClick={() => {
              setSelectedHub("");
              setSelectedProject("");
            }}>All workspaces</button>
          </div>

          <div className="module-toolbar">
            <h3>Workspace members</h3>
            <span className="module-chip">{members.length} members</span>
          </div>
          <div className="module-list">
            {members.map((member) => (
              <article className="module-list-item" key={member.user_id}>
                <div>
                  <strong>{member.display_name}</strong>
                  {member.username && <small>@{member.username}</small>}
                </div>
                <div className="module-toolbar">
                  <span className="module-chip">{member.role}</span>
                  {["owner", "admin"].includes(selectedHubRole) && member.role !== "owner" && (
                    <button type="button" className="module-chip" disabled={busy} onClick={() => void removeMember(member.user_id)}>Remove</button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {["owner", "admin"].includes(selectedHubRole) && (
            <form onSubmit={(event) => {
              event.preventDefault();
              void submit({ action: "inviteMember", hubId: selectedHub, username: inviteUsername });
            }}>
              <h3>Invite a Connect member</h3>
              <p>Choose a connected member or enter a BLIN9 username. Invitations are sent to user accounts, independent of active account type.</p>
              <div className="module-inline-fields">
                <input aria-label="BLIN9 username" list="hub-connect-people" placeholder="Member username" value={inviteUsername} onChange={(event) => setInviteUsername(event.target.value)} minLength={3} maxLength={30} required />
                <datalist id="hub-connect-people">
                  {connections.filter((person) => person.username).map((person) => <option key={person.user_id} value={person.username || ""}>{person.full_name || person.username}</option>)}
                </datalist>
                <button disabled={busy}>Send invitation</button>
              </div>
            </form>
          )}
          {["owner", "admin"].includes(selectedHubRole) && outgoingInvitations.length > 0 && (
            <div className="mt-4">
              <h4>Pending invitations</h4>
              {outgoingInvitations.map((invitation) => (
                <article className="module-list-item" key={invitation.id}>
                  <div>
                    <strong>{invitation.invitee_name}</strong>
                    {invitation.username && <small>@{invitation.username}</small>}
                  </div>
                  <button type="button" className="module-chip" disabled={busy} onClick={() => void cancelInvitation(invitation.id)}>Cancel invite</button>
                </article>
              ))}
            </div>
          )}

          <h3>Create project</h3>
          <form onSubmit={(event) => {
            event.preventDefault();
            void submit({
              action: "createProject",
              hubId: selectedHub,
              name: projectName,
              description: projectDescription,
            });
          }}>
            <input
              placeholder="Project name"
              value={projectName}
              onChange={(event) => setProjectName(event.target.value)}
              maxLength={160}
              required
            />
            <textarea
              placeholder="Project description (optional)"
              value={projectDescription}
              onChange={(event) => setProjectDescription(event.target.value)}
              maxLength={2000}
            />
            <button disabled={busy}>Add project</button>
          </form>

          <div className="module-toolbar">
            <h3>Projects</h3>
            <span className="module-chip">{projects.length} projects</span>
          </div>
          {projects.length === 0 ? <p>No projects in this workspace yet.</p> : (
            <div>
              {projects.map((project) => (
                <article className="module-list-item" key={project.id}>
                  <div>
                    <h3>{project.name}</h3>
                    <p>{project.description || "No description provided."}</p>
                    <small>{project.status.replace("_", " ")} · {project.task_count} tasks</small>
                    {["owner", "admin"].includes(selectedHubRole) && (
                      <select
                        aria-label={"Project status for " + project.name}
                        value={["active", "on_hold", "completed"].includes(project.status) ? project.status : "active"}
                        disabled={busy}
                        onChange={(event) => void changeProjectStatus(project.id, event.target.value as "active" | "on_hold" | "completed")}
                      >
                        <option value="active">Active</option>
                        <option value="on_hold">On hold</option>
                        <option value="completed">Completed</option>
                      </select>
                    )}
                  </div>
                  <button
                    type="button"
                    className="module-chip"
                    aria-pressed={selectedProject === project.id}
                    onClick={() => {
                      setSelectedProject(project.id);
                      setError("");
                      setMessage("");
                    }}
                  >
                    {selectedProject === project.id ? "Selected" : "Open project"}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {selectedProject && (
        <section className="module-panel">
          <div className="module-toolbar">
            <div>
              <span className="module-chip">PROJECT TASKS</span>
              <h2>{selectedProjectName || "Selected project"}</h2>
            </div>
            <button type="button" className="module-chip" onClick={() => setSelectedProject("")}>Close</button>
          </div>

          <h3>Add task</h3>
          <form onSubmit={(event) => {
            event.preventDefault();
            void submit({
              action: "createTask",
              projectId: selectedProject,
              title: taskTitle,
              description: taskDescription,
              assigneeId: taskAssigneeId || null,
              dueAt: taskDueAt ? new Date(taskDueAt).toISOString() : null,
            });
          }}>
            <input
              placeholder="Task title"
              value={taskTitle}
              onChange={(event) => setTaskTitle(event.target.value)}
              maxLength={180}
              required
            />
            <textarea
              placeholder="Task details (optional)"
              value={taskDescription}
              onChange={(event) => setTaskDescription(event.target.value)}
              maxLength={2000}
            />
            <div className="module-inline-fields">
              {["owner", "admin"].includes(selectedHubRole) && (
                <select aria-label="Assign task to a Hub member" value={taskAssigneeId} onChange={(event) => setTaskAssigneeId(event.target.value)}>
                  <option value="">Unassigned</option>
                  {members.map((member) => (
                    <option key={member.user_id} value={member.user_id}>{member.display_name} · {member.role}</option>
                  ))}
                </select>
              )}
              <input aria-label="Task due date" type="datetime-local" value={taskDueAt} onChange={(event) => setTaskDueAt(event.target.value)} />
            </div>
            <button disabled={busy}>Add task</button>
          </form>

          <div className="module-toolbar">
            <h3>Task board</h3>
            <span className="module-chip">{tasks.length} tasks</span>
          </div>
          {tasks.length === 0 ? <p>No tasks yet. Add the first task above.</p> : (
            <div>
              {tasks.map((task) => (
                <article className="module-list-item" key={task.id}>
                  <div>
                    <h3>{task.title}</h3>
                    <p>{task.description || "No additional details."}</p>
                    {task.assignee_name && <small>Assigned to {task.assignee_name}</small>}
                    {task.due_at && <small>Due {new Date(task.due_at).toLocaleDateString()}</small>}
                  </div>
                  <select
                    aria-label={"Status for " + task.title}
                    value={task.status}
                    disabled={busy || !task.can_update}
                    onChange={(event) => void changeTaskStatus(task.id, event.target.value as Task["status"])}
                  >
                    {Object.entries(statusLabel).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </main>
  );
}
