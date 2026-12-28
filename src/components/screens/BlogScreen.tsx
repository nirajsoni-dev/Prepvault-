import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { BlogCategory, BlogPost } from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import {
  BLOG_CATEGORIES,
  fetchBlogPostById,
  fetchPublishedBlogPosts,
  formatBlogDate,
} from '../../firebase/blogService';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import { getRoleDefinition } from '../../utils/rbac';
import { BlogArticleTemplate } from '../blog/BlogArticleTemplate';
import { ArrowLeft, ArrowRight, BookOpen, PenSquare, Search, X } from 'lucide-react';

export const BlogScreen: React.FC = () => {
  const {
    currentUser,
    isAdmin,
    adminScope,
    setCurrentScreen,
    activeBlogPostId,
    setActiveBlogPostId,
  } = useApp();

  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(null);
  const [loadingPost, setLoadingPost] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'All' | BlogCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [readProgress, setReadProgress] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const canManageBlogs = useMemo(() => {
    if (!isAdmin) return false;
    return getRoleDefinition(adminScope.role, adminScope.customRole).canManageBlogs;
  }, [isAdmin, adminScope.role, adminScope.customRole]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPublishedBlogPosts(60)
      .then(list => {
        if (!cancelled) setPosts(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load selected post from activeBlogPostId (either from cache or direct Firestore fetch for deep links)
  useEffect(() => {
    if (!activeBlogPostId) {
      setSelectedPost(null);
      setReadProgress(0);
      return;
    }
    const localMatch = posts.find(p => p.id === activeBlogPostId);
    if (localMatch) {
      setSelectedPost(localMatch);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    let cancelled = false;
    setLoadingPost(true);
    fetchBlogPostById(activeBlogPostId)
      .then(fetched => {
        if (cancelled) return;
        if (fetched && (fetched.isPublished || canManageBlogs)) {
          setSelectedPost(fetched);
        } else {
          setSelectedPost(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPost(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBlogPostId, posts, canManageBlogs]);

  // Subtle reading progress bar when reading an article
  useEffect(() => {
    if (!selectedPost) {
      setReadProgress(0);
      return;
    }
    const handleScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setReadProgress(100);
        return;
      }
      setReadProgress(Math.min(100, Math.max(0, Math.round((window.scrollY / total) * 100))));
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [selectedPost]);

  const showNotice = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(prev => (prev === msg ? null : prev)), 2200);
  };

  const openPost = (postId: string) => {
    setActiveBlogPostId(postId);
    window.history.replaceState(null, '', `${window.location.pathname}#blog/${postId}`);
  };

  const closePost = () => {
    setActiveBlogPostId(null);
    window.history.replaceState(null, '', `${window.location.pathname}#blog`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToApp = () => {
    setActiveBlogPostId(null);
    window.history.replaceState(null, '', window.location.pathname);
    setCurrentScreen(currentUser ? 'main' : 'login');
  };

  const handleOpenManage = () => {
    window.history.replaceState(null, '', `${window.location.pathname}#admin`);
    setCurrentScreen('admin');
  };

  const handleCopyPostLink = (post: BlogPost) => {
    const url = `${window.location.origin}${window.location.pathname}#blog/${post.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    showNotice('Article link copied');
  };

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter(p => {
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
  }, [posts, categoryFilter, searchQuery]);

  const leadPost = filteredPosts.length > 0 && !searchQuery.trim() ? filteredPosts[0] : null;
  const gridPosts = leadPost ? filteredPosts.slice(1) : filteredPosts;

  const relatedPosts = useMemo(() => {
    if (!selectedPost) return [];
    return posts
      .filter(p => p.id !== selectedPost.id)
      .sort((a, b) => {
        const aSame = a.category === selectedPost.category ? 1 : 0;
        const bSame = b.category === selectedPost.category ? 1 : 0;
        return bSame - aSame;
      })
      .slice(0, 3);
  }, [posts, selectedPost]);

  return (
    <div className="min-h-screen w-full bg-[#F6F7F9] text-slate-900 flex flex-col">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={closePost}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            PrepVault Blog
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('All');
                closePost();
              }}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              All Articles
            </button>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('Exam Updates');
                closePost();
              }}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Exam Updates
            </button>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('Study Strategy');
                closePost();
              }}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Strategy
            </button>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('Guides');
                closePost();
              }}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Guides
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-2 shrink-0">
            {canManageBlogs && (
              <button
                type="button"
                onClick={handleOpenManage}
                className="hidden sm:inline-flex h-9 px-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <PenSquare className="w-3.5 h-3.5" />
                <span>Manage Blog</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleBackToApp}
              className="h-9 px-4 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{currentUser ? 'Back to App' : 'Sign In'}</span>
            </button>
          </div>
        </div>

        {/* Reading Depth Progress Hairline */}
        {selectedPost && (
          <div className="h-[2px] w-full bg-slate-100">
            <div
              className="h-full bg-emerald-600 transition-all duration-150"
              style={{ width: `${readProgress}%` }}
            />
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {loadingPost ? (
          <div className="py-20 text-center text-sm text-slate-500">Loading article...</div>
        ) : selectedPost ? (
          <div className="space-y-8">
            <button
              type="button"
              onClick={closePost}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to all blog posts</span>
            </button>

            <BlogArticleTemplate
              post={selectedPost}
              relatedPosts={relatedPosts}
              onSelectRelated={openPost}
              onCopyLink={handleCopyPostLink}
            />
          </div>
        ) : (
          <div className="space-y-8">
            {/* Editorial Header & Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-200/90">
              <div className="space-y-2 max-w-xl">
                <p className="text-xs font-medium text-emerald-700">Information &amp; Editorial Archive</p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
                  Guides, Updates &amp; Exam Information
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Every article follows one clean reading layout so exam notices, study plans, and important guides stay easy to scan.
                </p>
              </div>

              <div className="relative w-full lg:w-72 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search articles..."
                  className="w-full h-10 pl-10 pr-9 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:border-emerald-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Category Filter Bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(['All', ...BLOG_CATEGORIES] as const).map(cat => {
                const isActive = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`h-9 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Content States */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {[1, 2, 3].map(n => (
                  <div key={n} className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden animate-pulse">
                    <div className="aspect-[16/10] bg-slate-200" />
                    <div className="p-5 space-y-3">
                      <div className="h-3 w-24 bg-slate-200 rounded" />
                      <div className="h-5 w-4/5 bg-slate-200 rounded" />
                      <div className="h-3 w-full bg-slate-100 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="bg-white border border-dashed border-slate-300 rounded-2xl px-6 py-16 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                  <BookOpen className="w-5 h-5" />
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {posts.length === 0 ? 'No blog posts published yet' : 'No matching articles found'}
                </h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  {posts.length === 0
                    ? 'Articles published from the Admin Panel will appear here automatically using the uniform blog template.'
                    : 'Try another category or clear your search filter.'}
                </p>
                {posts.length === 0 && canManageBlogs && (
                  <button
                    type="button"
                    onClick={handleOpenManage}
                    className="mt-2 h-10 px-5 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <PenSquare className="w-3.5 h-3.5" />
                    <span>Write First Blog Post</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-8">
                {/* Tier 1: Lead Story */}
                {leadPost && (() => {
                  const leadPreset = getBannerPreset(leadPost.coverBanner);
                  const leadImg = isSafeImageBannerUrl(leadPost.coverBanner);
                  const leadExam =
                    leadPost.targetExam === 'all'
                      ? 'All Exams'
                      : EXAMS_LIST.find(e => e.id === leadPost.targetExam)?.shortName || leadPost.targetExam;
                  return (
                    <button
                      type="button"
                      onClick={() => openPost(leadPost.id)}
                      className="w-full bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch text-left group transition-colors cursor-pointer"
                    >
                      <div className={`lg:col-span-7 relative min-h-[220px] lg:min-h-[300px] overflow-hidden ${leadPreset.gradientClass}`}>
                        {leadImg ? (
                          <img
                            src={leadPost.coverBanner}
                            alt={leadPost.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                            onError={e => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="absolute inset-0 flex flex-col justify-end p-8 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent">
                            <span className={`text-xs font-semibold ${leadPreset.accentTextClass}`}>
                              {leadPost.category} · {leadExam}
                            </span>
                            <span className="font-display text-2xl font-bold text-white mt-1 line-clamp-2">
                              {leadPost.title}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-center gap-3">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span className="font-semibold text-emerald-700">{leadPost.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{leadExam}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatBlogDate(leadPost.updatedAt || leadPost.createdAt)}</span>
                          {leadPost.isPinned && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-900">Featured</span>
                            </>
                          )}
                        </div>
                        <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 group-hover:text-emerald-700 transition-colors leading-tight text-balance">
                          {leadPost.title}
                        </h2>
                        {leadPost.subtitle && (
                          <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                            {leadPost.subtitle}
                          </p>
                        )}
                        <div className="pt-2 flex items-center justify-between text-xs">
                          <span className="text-slate-500 tabular-nums">
                            {leadPost.authorName} · {leadPost.readMinutes} min read
                          </span>
                          <span className="font-semibold text-slate-900 group-hover:text-emerald-700 inline-flex items-center gap-1 whitespace-nowrap">
                            <span>Read article</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })()}

                {/* Tier 2: Uniform Article Grid */}
                {gridPosts.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {gridPosts.map(post => {
                      const preset = getBannerPreset(post.coverBanner);
                      const safeImg = isSafeImageBannerUrl(post.coverBanner);
                      const examLabel =
                        post.targetExam === 'all'
                          ? 'All Exams'
                          : EXAMS_LIST.find(e => e.id === post.targetExam)?.shortName || post.targetExam;
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => openPost(post.id)}
                          className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl overflow-hidden flex flex-col text-left group transition-colors cursor-pointer"
                        >
                          <div className={`relative aspect-[16/10] w-full overflow-hidden ${preset.gradientClass}`}>
                            {safeImg ? (
                              <img
                                src={post.coverBanner}
                                alt={post.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                onError={e => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            ) : (
                              <div className="absolute inset-0 flex items-end p-5 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent">
                                <span className={`text-xs font-semibold ${preset.accentTextClass}`}>
                                  {post.category} · {examLabel}
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="p-5 flex-1 flex flex-col gap-2.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                              <span className="font-semibold text-emerald-700">{post.category}</span>
                              <span aria-hidden="true">·</span>
                              <span>{examLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{post.readMinutes} min read</span>
                            </div>
                            <h3 className="font-display text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug line-clamp-2">
                              {post.title}
                            </h3>
                            {post.subtitle && (
                              <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                                {post.subtitle}
                              </p>
                            )}
                            <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                              <span className="text-slate-500 tabular-nums truncate">
                                {formatBlogDate(post.updatedAt || post.createdAt)}
                              </span>
                              <span className="font-semibold text-slate-900 group-hover:text-emerald-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                                <span>Read</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200/80 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>PrepVault Blog · Standardized Informational Archive</span>
          <button
            type="button"
            onClick={handleBackToApp}
            className="font-semibold text-slate-700 hover:text-emerald-700 cursor-pointer"
          >
            Return to PrepVault
          </button>
        </div>
      </footer>

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};
