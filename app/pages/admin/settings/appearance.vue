<script setup>
/**
 * 主题定制。四个维度真正接线：中性色系、强调色、圆角、字体。
 * 保存写进 settings.theme，由 useSiteSettings 的消费方生成样式表作用到全站。
 *
 * 预览是「局部」的 —— 只在右侧预览框内生效，不污染后台自身：
 * 全站只在点保存的那一刻改变。
 */
import { Check, Layers, Palette, RotateCcw, Save, Square, Type } from 'lucide-vue-next';
import PageHeader from '~/components/ui/PageHeader.vue';
import Button from '~/components/ui/Button.vue';
import Card from '~/components/ui/Card.vue';
import Input from '~/components/ui/Input.vue';
import ThemePreview from '~/components/ThemePreview.vue';
import Toast from '~/components/Toast.vue';
import { useToast } from '~/composables/useModal';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { ACCENT_SWATCHES, FONT_STACKS, NEUTRALS, PRESET_THEMES, RADIUS_SCALES } from '~/theme/palettes';
import { hexToHsl, hslToHex, isSameTheme, matchPresetId, normalizeHex, resolveTheme, tokenToCss } from '~/theme/apply';

definePageMeta({ layout: 'admin' });

const TABS = [
  { id: 'presets', label: '预设主题' },
  { id: 'custom', label: '自定义' },
];

const HUE_TRACK =
  'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)';

const { settings, updateSettings } = useSiteSettings();
const { showToast, isOpen: isToastOpen, toastConfig, closeToast } = useToast();

const saved = computed(() => resolveTheme(settings.value));
// draft 为 null 表示「跟随已保存的主题」，避免设置异步到达后草稿与已保存值脱节
const draft = ref(null);
const tab = ref('presets');
const saving = ref(false);
// 色值输入框需要自己的文本状态，否则用户删到一半就会被回写覆盖
const accentText = ref(null);

const current = computed(() => draft.value || saved.value);
const dirty = computed(() => !isSameTheme(current.value, saved.value));
const activePresetId = computed(() => matchPresetId(current.value));
const siteName = computed(() => settings.value?.siteName || 'HappyHome');

const update = (patch) => {
  draft.value = { ...(draft.value || saved.value), presetId: 'custom', ...patch };
};

const selectPreset = (preset) => {
  accentText.value = null;
  draft.value = {
    presetId: preset.id,
    neutral: preset.neutral,
    accent: preset.accent,
    radius: preset.radius,
    font: preset.font,
  };
};

const pickAccent = (hex) => {
  accentText.value = null;
  update({ accent: normalizeHex(hex) || current.value.accent });
};

const handleAccentText = (value) => {
  accentText.value = value;
  const normalized = normalizeHex(value);
  if (normalized) update({ accent: normalized });
};

// 保留未取整的原始分量：拖动某一通道时其余通道沿用精确值，
// 否则每次拖动都会因为四舍五入让颜色悄悄偏移。
const hsl = reactive({ h: 0, s: 0, l: 0 });
watch(
  () => current.value.accent,
  (accent) => {
    const [h, s, l] = hexToHsl(accent);
    hsl.h = h;
    hsl.s = s;
    hsl.l = l;
  },
  { immediate: true }
);

const setHsl = (nextHue, nextSaturation, nextLightness) => {
  accentText.value = null;
  update({ accent: hslToHex(nextHue, nextSaturation, nextLightness) });
};

const handleReset = () => {
  accentText.value = null;
  draft.value = null;
};

const handleSave = async () => {
  saving.value = true;
  try {
    await updateSettings({
      theme: {
        presetId: activePresetId.value,
        neutral: current.value.neutral,
        accent: current.value.accent,
        radius: current.value.radius,
        font: current.value.font,
      },
    });
    draft.value = null;
    showToast('主题已保存，全站已生效', 'success');
  } catch (err) {
    showToast(err.message || '保存主题失败', 'error');
  } finally {
    saving.value = false;
  }
};

const activePresetName = computed(
  () => PRESET_THEMES.find((preset) => preset.id === activePresetId.value)?.name || '自定义组合'
);
</script>

<template>
  <div class="p-6">
    <PageHeader
      title="主题定制"
      description="预设一键切换，或自行组合中性色系、强调色、圆角与字体。保存后全站立即生效。"
    >
      <template #actions>
        <Button variant="ghost" :icon-left="RotateCcw" :disabled="!dirty" @click="handleReset">还原</Button>
        <Button :icon-left="Save" :loading="saving" :disabled="!dirty" @click="handleSave">保存主题</Button>
      </template>
    </PageHeader>

    <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <Card padding="none" class="self-start">
        <div class="px-4 py-3 border-b border-line">
          <div class="inline-flex p-0.5 rounded-lg bg-surface-2 border border-line">
            <button
              v-for="item in TABS"
              :key="item.id"
              type="button"
              class="h-8 px-3.5 rounded-md text-sm font-medium transition-colors duration-100 ease-entry"
              :class="tab === item.id ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg'"
              @click="tab = item.id"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <div class="p-4">
          <div v-if="tab === 'presets'" class="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            <button
              v-for="preset in PRESET_THEMES"
              :key="preset.id"
              type="button"
              class="text-left rounded-lg border overflow-hidden transition-colors duration-100 ease-entry"
              :class="activePresetId === preset.id ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted/60'"
              @click="selectPreset(preset)"
            >
              <!-- 缩略图就是用这套主题真渲染出来的迷你站点，不是配图 -->
              <ThemePreview :theme="preset" mode="light" :site-name="siteName" :framed="false" />
              <div class="flex items-start justify-between gap-2 px-3 py-2.5 border-t border-line bg-surface">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-fg truncate">{{ preset.name }}</p>
                  <p class="text-xs text-muted mt-0.5 truncate">{{ preset.note }}</p>
                </div>
                <span
                  class="mt-0.5 w-4 h-4 rounded-full shrink-0 flex items-center justify-center"
                  :class="activePresetId === preset.id ? 'bg-accent text-accent-fg' : 'border border-line'"
                >
                  <Check v-if="activePresetId === preset.id" class="w-3 h-3" />
                </span>
              </div>
            </button>
          </div>

          <div v-else>
            <!-- 中性色系 -->
            <div class="py-5 border-b border-line">
              <div class="flex items-start gap-2.5 mb-3.5">
                <Layers class="w-4 h-4 text-muted mt-0.5 shrink-0" />
                <div class="min-w-0">
                  <h3 class="text-sm font-semibold text-fg">中性色系</h3>
                  <p class="text-xs text-muted mt-0.5">决定页面底色、卡片面、正文与描边</p>
                </div>
              </div>
              <div class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <button
                  v-for="(ramp, key) in NEUTRALS"
                  :key="key"
                  type="button"
                  class="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left transition-colors duration-100 ease-entry"
                  :class="current.neutral === key ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted/60'"
                  @click="update({ neutral: key })"
                >
                  <span class="flex w-7 h-7 shrink-0 rounded border border-line overflow-hidden">
                    <span class="flex-1" :style="{ background: tokenToCss(ramp.light.bg) }" />
                    <span class="flex-1" :style="{ background: tokenToCss(ramp.light.surface) }" />
                    <span class="flex-1" :style="{ background: tokenToCss(ramp.light.fg) }" />
                  </span>
                  <span class="min-w-0">
                    <span class="block text-sm font-medium text-fg">{{ ramp.label }}</span>
                    <span class="block text-xs text-muted truncate">{{ ramp.hint }}</span>
                  </span>
                </button>
              </div>
            </div>

            <!-- 强调色 -->
            <div class="py-5 border-b border-line">
              <div class="flex items-start gap-2.5 mb-3.5">
                <Palette class="w-4 h-4 text-muted mt-0.5 shrink-0" />
                <div class="min-w-0">
                  <h3 class="text-sm font-semibold text-fg">强调色</h3>
                  <p class="text-xs text-muted mt-0.5">按钮、链接与选中态统一使用这一色，其余色阶由它推导</p>
                </div>
              </div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="swatch in ACCENT_SWATCHES"
                  :key="swatch.hex"
                  type="button"
                  :title="swatch.label"
                  :aria-label="swatch.label"
                  class="w-7 h-7 rounded-full border transition-transform duration-100 ease-entry active:scale-[0.97]"
                  :class="current.accent.toUpperCase() === swatch.hex.toUpperCase()
                    ? 'border-fg ring-2 ring-accent ring-offset-2 ring-offset-surface'
                    : 'border-line'"
                  :style="{ background: swatch.hex }"
                  @click="pickAccent(swatch.hex)"
                />
              </div>

              <div class="mt-4 space-y-3 max-w-md">
                <div class="flex items-center gap-3">
                  <span class="text-xs text-muted w-8 shrink-0">色值</span>
                  <Input
                    v-model="accentText"
                    size="sm"
                    :model-value="accentText ?? current.accent"
                    placeholder="#B4552C"
                    class="w-32 font-mono uppercase"
                    @update:model-value="handleAccentText"
                    @blur="accentText = null"
                  />
                  <span class="w-6 h-6 rounded border border-line shrink-0" :style="{ background: current.accent }" />
                </div>

                <div class="flex items-center gap-3">
                  <span class="text-xs text-muted w-8 shrink-0">色相</span>
                  <input
                    type="range"
                    class="tone-slider flex-1 min-w-0"
                    min="0"
                    max="360"
                    :value="Math.round(hsl.h)"
                    :style="{ background: HUE_TRACK }"
                    @input="setHsl(Number($event.target.value), hsl.s, hsl.l)"
                  />
                  <span class="text-xs text-muted tabular-nums w-8 text-right shrink-0">{{ Math.round(hsl.h) }}</span>
                </div>
                <div class="flex items-center gap-3">
                  <span class="text-xs text-muted w-8 shrink-0">饱和</span>
                  <input
                    type="range"
                    class="tone-slider flex-1 min-w-0"
                    min="0"
                    max="100"
                    :value="Math.round(hsl.s)"
                    :style="{ background: `linear-gradient(to right, hsl(${hsl.h} 0% ${hsl.l}%), hsl(${hsl.h} 100% ${hsl.l}%))` }"
                    @input="setHsl(hsl.h, Number($event.target.value), hsl.l)"
                  />
                  <span class="text-xs text-muted tabular-nums w-8 text-right shrink-0">{{ Math.round(hsl.s) }}</span>
                </div>
                <div class="flex items-center gap-3">
                  <span class="text-xs text-muted w-8 shrink-0">明度</span>
                  <input
                    type="range"
                    class="tone-slider flex-1 min-w-0"
                    min="0"
                    max="100"
                    :value="Math.round(hsl.l)"
                    :style="{ background: `linear-gradient(to right, #000, hsl(${hsl.h} ${hsl.s}% 50%), #fff)` }"
                    @input="setHsl(hsl.h, hsl.s, Number($event.target.value))"
                  />
                  <span class="text-xs text-muted tabular-nums w-8 text-right shrink-0">{{ Math.round(hsl.l) }}</span>
                </div>
              </div>
            </div>

            <!-- 圆角 -->
            <div class="py-5 border-b border-line">
              <div class="flex items-start gap-2.5 mb-3.5">
                <Square class="w-4 h-4 text-muted mt-0.5 shrink-0" />
                <div class="min-w-0">
                  <h3 class="text-sm font-semibold text-fg">圆角</h3>
                  <p class="text-xs text-muted mt-0.5">全站转角的锐利程度</p>
                </div>
              </div>
              <div class="flex flex-wrap gap-2.5">
                <button
                  v-for="(scale, key) in RADIUS_SCALES"
                  :key="key"
                  type="button"
                  class="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left transition-colors duration-100 ease-entry"
                  :class="current.radius === key ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted/60'"
                  @click="update({ radius: key })"
                >
                  <span class="w-6 h-6 shrink-0 border-2 border-fg/50" :style="{ borderRadius: scale.vars.lg }" />
                  <span>
                    <span class="block text-sm font-medium text-fg">{{ scale.label }}</span>
                    <span class="block text-xs text-muted">{{ scale.hint }}</span>
                  </span>
                </button>
              </div>
            </div>

            <!-- 字体 -->
            <div class="py-5">
              <div class="flex items-start gap-2.5 mb-3.5">
                <Type class="w-4 h-4 text-muted mt-0.5 shrink-0" />
                <div class="min-w-0">
                  <h3 class="text-sm font-semibold text-fg">字体</h3>
                  <p class="text-xs text-muted mt-0.5">只列中文有真字形的系统字体，不加载网络字体</p>
                </div>
              </div>
              <div class="grid gap-2.5 sm:grid-cols-2">
                <button
                  v-for="(font, key) in FONT_STACKS"
                  :key="key"
                  type="button"
                  class="px-3 py-2.5 rounded-lg border text-left transition-colors duration-100 ease-entry"
                  :class="current.font === key ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted/60'"
                  @click="update({ font: key })"
                >
                  <span class="block text-base text-fg truncate" :style="{ fontFamily: font.stack }">
                    中文字形 Aa 123
                  </span>
                  <span class="block text-xs text-muted mt-1">{{ font.label }} · {{ font.hint }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <Card padding="none" class="self-start xl:sticky xl:top-6">
        <div class="flex items-center justify-between gap-3 px-4 py-3 border-b border-line">
          <h2 class="text-sm font-semibold text-fg">实时预览</h2>
          <span class="text-xs text-muted truncate">{{ activePresetName }}</span>
        </div>

        <div class="p-4 space-y-4">
          <div>
            <p class="text-xs text-muted mb-2">亮色</p>
            <ThemePreview :theme="current" mode="light" :site-name="siteName" />
          </div>
          <div>
            <p class="text-xs text-muted mb-2">暗色</p>
            <ThemePreview :theme="current" mode="dark" :site-name="siteName" />
          </div>
        </div>

        <div class="px-4 py-3 border-t border-line space-y-1.5">
          <div class="flex items-center justify-between gap-3 text-xs">
            <span class="text-muted shrink-0">中性色系</span>
            <span class="text-fg truncate">{{ NEUTRALS[current.neutral].label }}</span>
          </div>
          <div class="flex items-center justify-between gap-3 text-xs">
            <span class="text-muted shrink-0">强调色</span>
            <span class="text-fg truncate font-mono">{{ current.accent }}</span>
          </div>
          <div class="flex items-center justify-between gap-3 text-xs">
            <span class="text-muted shrink-0">圆角</span>
            <span class="text-fg truncate">{{ RADIUS_SCALES[current.radius].label }}</span>
          </div>
          <div class="flex items-center justify-between gap-3 text-xs">
            <span class="text-muted shrink-0">字体</span>
            <span class="text-fg truncate">{{ FONT_STACKS[current.font].label }}</span>
          </div>
        </div>
      </Card>
    </div>

    <Toast
      :is-open="isToastOpen"
      :message="toastConfig.message"
      :type="toastConfig.type"
      :duration="toastConfig.duration"
      @close="closeToast"
    />
  </div>
</template>
