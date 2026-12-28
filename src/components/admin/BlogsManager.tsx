import React, { useMemo, useState } from 'react';
import { BlogCategory, BlogPost, ExamType } from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import { auth } from '../../firebase/config';
import {
  adminDeleteBlogPost,
  adminSaveBlogPost,
  adminToggleBlogPin,
  adminToggleBlogPublish,
  BLOG_CATEGORIES,
  estimateReadMinutes,
  formatBlogDate,
  isSafeHttpUrl,
} from '../../firebase/blogService';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import { BannerPicker } from './BannerPicker';
import { BlogArticleTemplate } from '../blog/BlogArticleTemplate';
import {
  Copy,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';

interface BlogsManagerProps {
  blogPosts: BlogPost[];
  loading: boolean;
  allowedExamIds?: ExamType[];
  allowAllTarget?: boolean;
  canDelete?: boolean;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void>;
  onOpenPublicBlog: (postId?: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

interface BlogFormState {
  title: string;
  subtitle: string;
  category: BlogCategory;
  targetExam: ExamType | 'all';
  coverBanner: string;
  authorName: string;
  highlightsText: string;
  body: string;
  importantDate: string;
  referenceLabel: string;
  referenceUrl: string;
  tagsText: string;
  isPublished: boolean;
  isPinned: boolean;
}

function makeEmptyForm(defaultExam: ExamType | 'all'): BlogFormState {
  return {
    title: '',
    subtitle: '',
    category: 'Exam Updates',
    targetExam: defaultExam,
    coverBanner: 'preset:midnight',
    authorName: auth.currentUser?.displayName || 'Editorial Team',
    highlightsText: '',
    body: '',
    importantDate: '',
    referenceLabel: '',
    referenceUrl: '',
    tagsText: '',
    isPublished: true,
    isPinned: false,
  };
}

export const BlogsManager: React.FC<BlogsManagerProps> = ({
  blogPosts,
  loading,
  allowedExamIds,
  allowAllTarget = true,
  canDelete = true,
  isReadOnly = false,
  onRefresh,
  onOpenPublicBlog,
  onToast,
  onConfirm,
}) => {
  const availableExams = useMemo(
    () =>
      allowedExamIds && allowedExamIds.length > 0
        ? EXAMS_LIST.filter(e => allowedExamIds.includes(e.id))
        : EXAMS_LIST,
    [allowedExamIds]
  );
  const defaultExam: ExamType | 'all' = allowAllTarget
    ? 'all'
    : availableExams[0]?.id || 'jee-main';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'All' | BlogCategory>('All');

  const [showEditor, setShowEditor] = useState(false);
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [form, setForm] = useState<BlogFormState>(() => makeEmptyForm(defaultExam));
  const [saving, setSaving] = useState(false);

  const [previewPost, setPreviewPost] = useState<BlogPost | null>(null);

  const stats = useMemo(
    () => ({
      total: blogPosts.length,
      published: blogPosts.filter(p => p.isPublished).length,
      drafts: blogPosts.filter(p => !p.isPublished).length,
      pinned: blogPosts.filter(p => p.isPinned).length,
    }),
    [blogPosts]
  );

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blogPosts.filter(p => {
      if (statusFilter === 'published' && !p.isPublished) return false;
      if (statusFilter === 'draft' && p.isPublished) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.tags.some(t => t.toLowerCase().includes(q))
      );
    });
  }, [blogPosts, search, statusFilter, categoryFilter]);

  const parsedHighlights = useMemo(
    () =>
      form.highlightsText
        .split('\n')
        .map(line => line.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean)
        .slice(0, 5),
    [form.highlightsText]
  );

  const parsedTags = useMemo(
    () =>
      Array.from(
        new Set(
          form.tagsText
            .split(',')
            .map(t => t.trim())
            .filter(Boolean)
        )
      ).slice(0, 6),
    [form.tagsText]
  );

  const livePreviewPost: BlogPost = useMemo(
    () => ({
      id: editingPost?.id || 'preview-post',
      slug: editingPost?.slug || 'preview-post',
      title: form.title.trim() || 'Your Article Headline',
      subtitle: form.subtitle.trim(),
      category: form.category,
      targetExam: form.targetExam,
      coverBanner: form.coverBanner,
      authorName: form.authorName.trim() || 'Editorial Team',
      readMinutes: estimateReadMinutes(form.body, parsedHighlights),
      highlights: parsedHighlights,
      body: form.body,
      importantDate: form.importantDate.trim(),
      referenceLabel: form.referenceLabel.trim(),
      referenceUrl: form.referenceUrl.trim(),
      tags: parsedTags,
      isPublished: form.isPublished,
      isPinned: form.isPinned,
      createdBy: auth.currentUser?.uid || 'preview',
      createdAt: editingPost?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [editingPost, form, parsedHighlights, parsedTags]
  );

  const openCreate = () => {
    setEditingPost(null);
    setForm(makeEmptyForm(defaultExam));
    setEditorMode('write');
    setShowEditor(true);
  };

  const openEdit = (post: BlogPost) => {
    setEditingPost(post);
    setForm({
      title: post.title,
      subtitle: post.subtitle,
      category: post.category,
      targetExam: post.targetExam,
      coverBanner: post.coverBanner || 'preset:midnight',
      authorName: post.authorName,
      highlightsText: post.highlights.join('\n'),
      body: post.body,
      importantDate: post.importantDate || '',
      referenceLabel: post.referenceLabel || '',
      referenceUrl: post.referenceUrl || '',
      tagsText: post.tags.join(', '),
      isPublished: post.isPublished,
      isPinned: post.isPinned,
    });
    setEditorMode('write');
    setShowEditor(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) {
      onToast('Your role is read-only.', 'error');
      return;
    }
    if (form.title.trim().length < 4) {
      onToast('Title must be at least 4 characters.', 'error');
      return;
    }
    if (form.body.trim().length < 10) {
      onToast('Article body must be at least 10 characters.', 'error');
      return;
    }
    if (form.referenceUrl.trim() && !isSafeHttpUrl(form.referenceUrl)) {
      onToast('Reference link must start with https:// or http://', 'error');
      return;
    }
    setSaving(true);
    try {
      await adminSaveBlogPost(
        {
          title: form.title,
          subtitle: form.subtitle,
          category: form.category,
          targetExam: form.targetExam,
          coverBanner: form.coverBanner,
          authorName: form.authorName,
          highlights: parsedHighlights,
          body: form.body,
          importantDate: form.importantDate,
          referenceLabel: form.referenceLabel,
          referenceUrl: form.referenceUrl,
          tags: parsedTags,
          isPublished: form.isPublished,
          isPinned: form.isPinned,
        },
        editingPost?.id
      );
      onToast(editingPost ? 'Blog post updated' : 'Blog post created using uniform template');
      setShowEditor(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save blog post.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (post: BlogPost) => {
    try {
      await adminToggleBlogPublish(post.id, !post.isPublished, post.title);
      onToast(post.isPublished ? 'Moved to draft' : 'Published to blog site');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleTogglePin = async (post: BlogPost) => {
    try {
      await adminToggleBlogPin(post.id, !post.isPinned, post.title);
      onToast(post.isPinned ? 'Unpinned post' : 'Pinned as featured lead story');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update pin.', 'error');
    }
  };

  const handleDelete = (post: BlogPost) => {
    onConfirm({
      title: 'Delete blog post',
      message: `Permanently delete "${post.title}"? This cannot be undone.`,
      confirmLabel: 'Delete post',
      onConfirm: async () => {
        try {
          await adminDeleteBlogPost(post.id, post.title);
          onToast('Blog post deleted');
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete blog post.', 'error');
        }
      },
    });
  };

  const handleCopyLink = (post: BlogPost) => {
    const url = `${window.location.origin}${window.location.pathname}#blog/${post.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    onToast('Copied shareable blog URL');
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Blog Posts</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            All posts automatically render inside the same uniform article template.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenPublicBlog()}
            className="h-9 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Blog Site</span>
          </button>
          {!isReadOnly && (
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Blog Post</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Total Posts</span>
          <span className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-0.5 block">
            {stats.total}
          </span>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Published</span>
          <span className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-0.5 block">
            {stats.published}
          </span>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Drafts</span>
          <span className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-0.5 block">
            {stats.drafts}
          </span>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Featured</span>
          <span className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-0.5 block">
            {stats.pinned}
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by title, author, category, or tag..."
            className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value as 'All' | BlogCategory)}
            className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
          >
            <option value="All">All Categories</option>
            {BLOG_CATEGORIES.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(['all', 'published', 'draft'] as const).map(st => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`h-7 px-3 rounded-lg text-xs font-semibold capitalize cursor-pointer transition-colors ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* List */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">Loading blog posts...</div>
        ) : filteredPosts.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              {blogPosts.length === 0 ? 'No blog posts yet' : 'No matching blog posts'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Create your first informational article and it will automatically publish into the standardized blog template.
            </p>
            {blogPosts.length === 0 && !isReadOnly && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-2 h-9 px-4 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Post</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredPosts.map(post => {
              const preset = getBannerPreset(post.coverBanner);
              const safeImg = isSafeImageBannerUrl(post.coverBanner);
              const examLabel =
                post.targetExam === 'all'
                  ? 'All Exams'
                  : EXAMS_LIST.find(e => e.id === post.targetExam)?.shortName || post.targetExam;
              return (
                <div
                  key={post.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className={`w-full sm:w-28 h-20 sm:h-[68px] rounded-xl overflow-hidden shrink-0 ${preset.gradientClass}`}>
                    {safeImg && (
                      <img
                        src={post.coverBanner}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        onError={e => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                      <span className={post.isPublished ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                        {post.isPublished ? 'Published' : 'Draft'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{post.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{examLabel}</span>
                      {post.isPinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-slate-900">Featured</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 truncate">{post.title}</h3>
                    <p className="text-xs text-slate-500 truncate">
                      {post.authorName} · {post.readMinutes} min read · {formatBlogDate(post.updatedAt || post.createdAt)}
                      {post.highlights.length > 0 ? ` · ${post.highlights.length} takeaways` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setPreviewPost(post)}
                      title="Preview with uniform template"
                      className="h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span className="hidden xl:inline">Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyLink(post)}
                      title="Copy shareable link"
                      className="h-8 w-8 rounded-lg border border-slate-200 hover:bg-white text-slate-600 flex items-center justify-center cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {!isReadOnly && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleTogglePin(post)}
                          title={post.isPinned ? 'Unpin featured post' : 'Pin as featured lead story'}
                          className={`h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                            post.isPinned
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 hover:bg-white text-slate-600'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(post)}
                          title={post.isPublished ? 'Unpublish to draft' : 'Publish post'}
                          className={`h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                            post.isPublished
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 hover:bg-white text-slate-600'
                          }`}
                        >
                          {post.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(post)}
                          title="Edit post"
                          className="h-8 w-8 rounded-lg border border-slate-200 hover:bg-white text-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    {!isReadOnly && canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(post)}
                        title="Delete post"
                        className="h-8 w-8 rounded-lg border border-slate-200 hover:border-red-200 hover:bg-red-50 text-slate-500 hover:text-red-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Modal with Write | Live Uniform Template Preview */}
      {showEditor && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-slate-900 truncate">
                  {editingPost ? 'Edit Blog Post' : 'New Blog Post'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Uniform template locked — every article uses the exact same layout.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setEditorMode('write')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      editorMode === 'write' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Write
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('preview')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      editorMode === 'preview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Live Preview
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSave} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-[#F6F7F9]">
                {editorMode === 'preview' ? (
                  <BlogArticleTemplate post={livePreviewPost} isPreview />
                ) : (
                  <div className="space-y-4 bg-white border border-slate-200/80 rounded-2xl p-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          Headline (Title) *
                        </label>
                        <input
                          type="text"
                          required
                          minLength={4}
                          maxLength={140}
                          value={form.title}
                          onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
                          placeholder="e.g., JEE Main 2027 Syllabus & Important Dates Guide"
                          className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          Short Summary / Subtitle
                        </label>
                        <input
                          type="text"
                          maxLength={240}
                          value={form.subtitle}
                          onChange={e => setForm(prev => ({ ...prev, subtitle: e.target.value }))}
                          placeholder="1-2 line deck shown below the headline and on blog cards"
                          className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">Category</label>
                        <select
                          value={form.category}
                          onChange={e => setForm(prev => ({ ...prev, category: e.target.value as BlogCategory }))}
                          className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                        >
                          {BLOG_CATEGORIES.map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">Applicable Exam</label>
                        <select
                          value={form.targetExam}
                          onChange={e => setForm(prev => ({ ...prev, targetExam: e.target.value as ExamType | 'all' }))}
                          className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                        >
                          {allowAllTarget && <option value="all">All Exams (General)</option>}
                          {availableExams.map(ex => (
                            <option key={ex.id} value={ex.id}>{ex.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">Author Name *</label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={80}
                          value={form.authorName}
                          onChange={e => setForm(prev => ({ ...prev, authorName: e.target.value }))}
                          placeholder="e.g., PrepVault Editorial"
                          className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          Important Date (optional)
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={form.importantDate}
                          onChange={e => setForm(prev => ({ ...prev, importantDate: e.target.value }))}
                          placeholder="e.g., 15 May 2027"
                          className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <BannerPicker
                      label="Cover Banner (16:9 Uniform Header)"
                      value={form.coverBanner}
                      onChange={next => setForm(prev => ({ ...prev, coverBanner: next }))}
                    />

                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Key Takeaways (one per line, max 5)
                      </label>
                      <textarea
                        rows={3}
                        value={form.highlightsText}
                        onChange={e => setForm(prev => ({ ...prev, highlightsText: e.target.value }))}
                        placeholder={'Application window closes on 15 May.\nFocus on NCERT Physics & Chemistry chapters.\nAttempt 2 full mocks every week.'}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs leading-relaxed focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-xs font-semibold text-slate-700">
                          Article Content * (Estimated {estimateReadMinutes(form.body, parsedHighlights)} min read)
                        </label>
                        <span className="text-[11px] text-slate-500">
                          Use <code className="font-mono bg-slate-100 px-1 rounded">## Heading</code> &amp; <code className="font-mono bg-slate-100 px-1 rounded">- Point</code>
                        </span>
                      </div>
                      <textarea
                        required
                        minLength={10}
                        maxLength={20000}
                        rows={9}
                        value={form.body}
                        onChange={e => setForm(prev => ({ ...prev, body: e.target.value }))}
                        placeholder={'Write your opening paragraph here.\n\n## Important Details\n- Eligibility and deadline details\n- Official syllabus changes\n\nAdd clear paragraphs separated by a blank line. Every post renders in the exact same clean layout.'}
                        className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm leading-relaxed focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          Official Reference Label (optional)
                        </label>
                        <input
                          type="text"
                          maxLength={100}
                          value={form.referenceLabel}
                          onChange={e => setForm(prev => ({ ...prev, referenceLabel: e.target.value }))}
                          placeholder="e.g., Official NTA Bulletin PDF"
                          className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          Official Reference URL (optional)
                        </label>
                        <input
                          type="url"
                          maxLength={500}
                          value={form.referenceUrl}
                          onChange={e => setForm(prev => ({ ...prev, referenceUrl: e.target.value }))}
                          placeholder="https://..."
                          className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                        Tags (comma-separated, max 6)
                      </label>
                      <input
                        type="text"
                        value={form.tagsText}
                        onChange={e => setForm(prev => ({ ...prev, tagsText: e.target.value }))}
                        placeholder="syllabus, jee, dates, strategy"
                        className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-slate-100 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                        <input
                          type="checkbox"
                          checked={form.isPublished}
                          onChange={e => setForm(prev => ({ ...prev, isPublished: e.target.checked }))}
                          className="rounded border-slate-300 accent-emerald-600"
                        />
                        <span>Publish immediately on Blog Site</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                        <input
                          type="checkbox"
                          checked={form.isPinned}
                          onChange={e => setForm(prev => ({ ...prev, isPinned: e.target.checked }))}
                          className="rounded border-slate-300 accent-emerald-600"
                        />
                        <span>Pin as featured lead story</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditorMode(m => (m === 'write' ? 'preview' : 'write'))}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  {editorMode === 'write' ? 'Preview in template' : 'Back to editor'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEditor(false)}
                    className="h-9 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-9 px-5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    {saving ? 'Saving...' : editingPost ? 'Save Changes' : 'Save Post'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Standalone Template Preview Modal */}
      {previewPost && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-4xl bg-[#F6F7F9] rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-slate-900">Uniform Template Preview</span>
              <div className="flex items-center gap-2">
                {previewPost.isPublished && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = previewPost.id;
                      setPreviewPost(null);
                      onOpenPublicBlog(id);
                    }}
                    className="h-8 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Live</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewPost(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5 sm:p-8">
              <BlogArticleTemplate post={previewPost} isPreview />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
