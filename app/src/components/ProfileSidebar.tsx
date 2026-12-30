import { useRef, useState } from "react";
import {
  Copy,
  Download,
  Edit3,
  Plus,
  Star,
  Trash2,
  Upload,
  Check,
  X,
} from "lucide-react";
import type { Profile } from "../types/ipc";
import { PROFILE_COLORS } from "../lib/actionUtils";

interface ProfileSidebarProps {
  profiles: Profile[];
  activeProfileId: string;
  onSwitchProfile: (profileId: string) => void;
  onCreateProfile: () => void;
  onDuplicateProfile: (profile: Profile) => void;
  onUpdateProfileMeta: (
    profileId: string,
    patch: Pick<Profile, "name" | "description" | "color">,
  ) => void;
  onSetDefault: (profileId: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onExportConfig: () => void;
  onImportConfig: (file: File) => void;
}

export function ProfileSidebar({
  profiles,
  activeProfileId,
  onSwitchProfile,
  onCreateProfile,
  onDuplicateProfile,
  onUpdateProfileMeta,
  onSetDefault,
  onDeleteProfile,
  onExportConfig,
  onImportConfig,
}: ProfileSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftColor, setDraftColor] = useState(PROFILE_COLORS[0]);

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0];

  function startEdit(p: Profile) {
    setEditingId(p.id);
    setDraftName(p.name);
    setDraftDesc(p.description);
    setDraftColor(p.color);
  }

  function commitEdit() {
    if (!editingId) return;
    const trimmed = draftName.trim();
    if (!trimmed) return;
    onUpdateProfileMeta(editingId, {
      name: trimmed,
      description: draftDesc.trim(),
      color: draftColor,
    });
    setEditingId(null);
  }

  return (
    <aside className="flex w-[236px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0D1017]">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 pt-3.5 pb-2">
        <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
          预设方案 ({profiles.length})
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onCreateProfile}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.08] bg-[#151924] text-zinc-300 transition hover:border-white/20 hover:text-white"
            title="新建预设"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          {activeProfile && (
            <button
              type="button"
              onClick={() => onDuplicateProfile(activeProfile)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.08] bg-[#151924] text-zinc-300 transition hover:border-white/20 hover:text-white"
              title="复制当前预设"
            >
              <Copy className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Profile list */}
      <div className="dial-scroll flex-1 space-y-1.5 overflow-y-auto px-2.5 py-1.5">
        {profiles.map((p) => {
          const isActive = p.id === activeProfileId;
          const isEditing = editingId === p.id;

          if (isEditing) {
            return (
              <div
                key={p.id}
                className="rounded-xl border border-white/15 bg-[#161B27] p-2.5"
              >
                <input
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="预设名称"
                  className="mb-1.5 w-full rounded-md border border-white/10 bg-[#0E1118] px-2 py-1 text-xs text-white outline-none focus:border-white/30"
                />
                <input
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  placeholder="简短描述"
                  className="mb-2 w-full rounded-md border border-white/10 bg-[#0E1118] px-2 py-1 text-[11px] text-zinc-300 outline-none focus:border-white/30"
                />
                <div className="mb-2.5 flex flex-wrap gap-1.5">
                  {PROFILE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setDraftColor(c)}
                      className={`h-4 w-4 rounded-full transition ${
                        draftColor === c
                          ? "scale-110 ring-2 ring-white/80 ring-offset-1 ring-offset-[#161B27]"
                          : "opacity-70 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11px] text-zinc-400 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={commitEdit}
                    className="inline-flex items-center gap-1 rounded-md bg-white/12 px-2 py-1 text-[11px] font-medium text-white hover:bg-white/20"
                  >
                    <Check className="h-3 w-3" />
                    保存
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={p.id}
              onClick={() => onSwitchProfile(p.id)}
              className={`group relative cursor-pointer rounded-xl border p-2.5 transition ${
                isActive
                  ? "border-white/15 bg-[#191E2B] shadow-sm"
                  : "border-transparent bg-transparent hover:border-white/[0.06] hover:bg-[#131722]"
              }`}
              style={
                isActive
                  ? {
                      boxShadow: `inset 2px 0 0 ${p.color}`,
                    }
                  : undefined
              }
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor: p.color,
                      boxShadow: isActive ? `0 0 10px ${p.color}` : "none",
                    }}
                  />
                  <span className="truncate text-xs font-medium text-white">
                    {p.name}
                  </span>
                  {p.isDefault && (
                    <Star
                      className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400"
                      aria-label="默认预设"
                    />
                  )}
                </div>

                {/* Hover quick actions */}
                <div
                  className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!p.isDefault && (
                    <button
                      type="button"
                      onClick={() => onSetDefault(p.id)}
                      className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-amber-300"
                      title="设为默认预设"
                    >
                      <Star className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                    title="编辑预设信息"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                  {profiles.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteProfile(p.id)}
                      className="rounded p-1 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
                      title="删除预设"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              <p className="mt-1 truncate pl-4 text-[11px] text-zinc-500">
                {p.description || "无简介"}
              </p>

              <div className="mt-1.5 flex items-center gap-2 pl-4 text-[10px] text-zinc-500">
                <span className="rounded bg-white/[0.05] px-1.5 py-0.5 font-mono tabular-nums">
                  {p.appRules.length} 个应用规则
                </span>
                {isActive && (
                  <span
                    className="font-medium"
                    style={{ color: p.color }}
                  >
                    当前激活
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer: Import / Export */}
      <div className="border-t border-white/[0.08] p-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImportConfig(file);
              e.target.value = "";
            }
          }}
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141822] px-2 py-1.5 text-[11px] text-zinc-300 transition hover:border-white/15 hover:bg-[#191E2B] hover:text-white"
          >
            <Upload className="h-3 w-3" />
            <span>导入 JSON</span>
          </button>
          <button
            type="button"
            onClick={onExportConfig}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141822] px-2 py-1.5 text-[11px] text-zinc-300 transition hover:border-white/15 hover:bg-[#191E2B] hover:text-white"
          >
            <Download className="h-3 w-3" />
            <span>导出 JSON</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
