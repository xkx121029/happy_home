/**
 * 公开页的 SEO 头部。
 *
 * 旧版每个公开页都手写一遍「createElement('meta') 循环」，约 70 行 × 2 处；
 * 这里收敛成一个 composable，字段语义与旧版逐项对应：
 *   title / description / keywords / ogImage / type / url /
 *   robots / noIndex / canonical / bingVerification / baiduVerification
 *
 * SEO 设置的优先级也保持一致：页面自己的 title/description 优先于
 * 设置里的 siteTitle/siteDescription，都没有才落到站点名/站点描述。
 *
 * useSeoMeta 在 SSR 阶段就输出 meta 标签 —— 这正是这次迁移唯一的
 * 用户可感知收益：搜索引擎抓到的是完整首屏，不再是空壳。
 */
export function usePublicSeo(options) {
  const { settings } = useSiteSettings();
  const requestUrl = useRequestURL();

  const resolved = computed(() => {
    const seo = settings.value?.seo || {};
    const siteName = settings.value?.siteName || 'HappyHome';
    const siteDescription = settings.value?.siteDescription || '';
    const siteUrl = String(settings.value?.siteUrl || '').replace(/\/$/, '');

    const title = options.title?.value ?? options.title ?? (seo.siteTitle || siteName);
    const description =
      options.description?.value ?? options.description ?? (seo.siteDescription || siteDescription);
    const keywords = options.keywords?.value ?? options.keywords ?? (seo.siteKeywords || '');
    const ogImage = options.ogImage?.value ?? options.ogImage ?? (seo.ogImage || '');
    const type = options.type?.value ?? options.type ?? 'website';
    // 没配 siteUrl 时退回当前请求的 origin，至少保证 og:url / canonical 指向本站
    const origin = siteUrl || requestUrl.origin;
    const url = options.url?.value ?? options.url ?? origin + requestUrl.path;
    const robots = seo.noIndex ? 'noindex, nofollow' : seo.robots || 'index, follow';

    return { seo, siteName, title, description, keywords, ogImage, type, origin, url, robots };
  });

  useHead({
    title: () => resolved.value.title,
    link: () =>
      resolved.value.seo.canonical ? [{ rel: 'canonical', href: resolved.value.url }] : [],
  });

  useSeoMeta({
    description: () => resolved.value.description || undefined,
    keywords: () => resolved.value.keywords || undefined,
    robots: () => resolved.value.robots,
    ogTitle: () => resolved.value.title,
    ogDescription: () => resolved.value.description || undefined,
    ogType: () => resolved.value.type,
    ogUrl: () => resolved.value.url,
    ogSiteName: () => resolved.value.siteName,
    ogImage: () => resolved.value.ogImage || undefined,
    twitterCard: () => 'summary_large_image',
    twitterTitle: () => resolved.value.title,
    twitterDescription: () => resolved.value.description || undefined,
    twitterImage: () => resolved.value.ogImage || undefined,
    msvalidate01: () => resolved.value.seo.bingVerification || undefined,
    baiduSiteVerification: () => resolved.value.seo.baiduVerification || undefined,
  });
}
