import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, apiError } from '../core/api.service';

type Seg = { t: 'text' | 'b' | 'link'; v: string; href?: string };
type Line = { bullet: boolean; segs: Seg[] };
type Msg = { role: 'user' | 'assistant'; content: string; lines: Line[]; error?: boolean };

const STORE_KEY = 'wat-assistant-chat';
const SUGGESTIONS = ['Track my order', 'Which service does my car need?', 'Help me choose tyres', 'Find a battery for my car'];

/** Turns the assistant's light markdown (links, **bold**, bullets) into safe segments; no HTML is injected. */
function parse(text: string): Line[] {
  return text.split('\n').filter((l, i, a) => l.trim() || (i > 0 && a[i - 1].trim())).map((raw) => {
    const bullet = /^\s*[-*•]\s+/.test(raw);
    const line = raw.replace(/^\s*[-*•]\s+/, '').replace(/^#+\s*/, '');
    const segs: Seg[] = [];
    const re = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;
    let at = 0, m: RegExpExecArray | null;
    while ((m = re.exec(line))) {
      if (m.index > at) segs.push({ t: 'text', v: line.slice(at, m.index) });
      if (m[1]) segs.push(/^(\/|https:\/\/)/.test(m[2]) ? { t: 'link', v: m[1], href: m[2] } : { t: 'text', v: m[1] });
      else segs.push({ t: 'b', v: m[3] });
      at = re.lastIndex;
    }
    if (at < line.length) segs.push({ t: 'text', v: line.slice(at) });
    return { bullet, segs };
  });
}

/** Floating shop assistant: tracks orders, suggests workshop services and picks products, via /api/store/assistant/. */
@Component({
  selector: 'assistant-chat',
  imports: [FormsModule],
  template: `
    @if (open()) {
      <section class="fixed inset-x-2 bottom-2 z-50 flex max-h-[min(640px,calc(100dvh-1rem))] flex-col overflow-hidden rounded-2xl border-2 border-asphalt bg-white shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[390px]" role="dialog" aria-label="Shop assistant">
        <header class="flex items-center gap-3 bg-road px-4 py-3 text-white">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full border-4 border-asphalt bg-flame"><span class="h-2 w-2 rounded-full bg-white"></span></span>
          <div class="min-w-0 flex-1">
            <p class="font-extrabold leading-tight">Shop assistant</p>
            <p class="text-xs font-semibold text-white/80">{{ enabled() === false ? 'Offline right now' : 'Orders, services and the right tyre' }}</p>
          </div>
          @if (msgs().length) {
            <button class="rounded-md px-2 py-1 text-xs font-bold text-white/85 hover:bg-white/15 hover:text-white" (click)="reset()">New chat</button>
          }
          <button class="grid h-8 w-8 place-items-center rounded-md hover:bg-white/15" (click)="open.set(false)" aria-label="Close assistant">
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        <div #log class="flex-1 space-y-3 overflow-y-auto bg-panel px-3 py-4 text-[15px] leading-relaxed" aria-live="polite">
          <div class="max-w-[88%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-2.5 text-[#3b4a5c]">
            Habari! I can <b class="text-ink">track an order or job</b>, help you <b class="text-ink">pick a workshop service</b> and find the <b class="text-ink">best tyre or part</b> for your car and budget.
          </div>
          @if (enabled() === false) {
            <div class="rounded-xl border-2 border-flame/40 bg-flame-soft px-3.5 py-3 text-sm text-ink">
              The assistant is offline at the moment. You can still <a class="font-bold text-flame-dark underline" (click)="go($event, '/track')" href="/track">track an order</a>, <a class="font-bold text-flame-dark underline" (click)="go($event, '/services#book')" href="/services#book">book the workshop</a> or call 0700 000 555.
            </div>
          }
          @for (m of msgs(); track $index) {
            <div class="flex" [class.justify-end]="m.role === 'user'">
              <div class="max-w-[88%] rounded-2xl px-3.5 py-2.5"
                   [class]="m.role === 'user' ? 'rounded-tr-sm bg-road text-white' : m.error ? 'rounded-tl-sm border border-brake/30 bg-red-50 text-brake' : 'rounded-tl-sm border border-line bg-white text-[#3b4a5c]'">
                @for (l of m.lines; track $index) {
                  <p [class.flex]="l.bullet" [class.gap-2]="l.bullet" [class.mt-1.5]="!$first">
                    @if (l.bullet) { <span class="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-flame"></span> }
                    <span>@for (s of l.segs; track $index) {@switch (s.t) {@case ('b') {<b class="text-ink">{{ s.v }}</b>} @case ('link') {<a [href]="s.href" (click)="go($event, s.href!)" class="font-bold text-road-dark underline decoration-flame decoration-2 underline-offset-2 hover:text-flame-dark">{{ s.v }}</a>} @default {{{ s.v }}}}}</span>
                  </p>
                }
              </div>
            </div>
          }
          @if (busy()) {
            <div class="flex w-16 gap-1.5 rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3.5" aria-label="Assistant is typing">
              <span class="h-2 w-2 animate-bounce rounded-full bg-road"></span><span class="h-2 w-2 animate-bounce rounded-full bg-flame [animation-delay:120ms]"></span><span class="h-2 w-2 animate-bounce rounded-full bg-road [animation-delay:240ms]"></span>
            </div>
          }
          @if (!msgs().length && enabled() !== false) {
            <div class="flex flex-wrap gap-2 pt-1">
              @for (s of suggestions; track s) {
                <button class="rounded-full border-2 border-road/30 bg-white px-3 py-1.5 text-sm font-bold text-road-dark transition hover:border-flame hover:text-flame-dark" (click)="send(s)">{{ s }}</button>
              }
            </div>
          }
        </div>

        <form class="flex items-end gap-2 border-t-2 border-line bg-white p-2.5" (ngSubmit)="send()">
          <textarea name="q" [(ngModel)]="draft" rows="1" maxlength="1500" (keydown.enter)="enter($any($event))" [disabled]="enabled() === false"
                    class="max-h-28 min-h-11 flex-1 resize-none rounded-xl border-2 border-line px-3 py-2 text-[15px] text-ink outline-none focus:border-road disabled:bg-panel"
                    [placeholder]="enabled() === false ? 'Assistant offline' : 'Ask about tyres, parts or an order'" aria-label="Message"></textarea>
          <button class="btn-accent h-11 w-11 shrink-0 !p-0" [disabled]="busy() || !draft.trim() || enabled() === false" aria-label="Send">
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
        </form>
      </section>
    } @else {
      <button class="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border-2 border-asphalt bg-road py-2 pl-2 pr-4 font-extrabold text-white shadow-[0_6px_0_#0e3f8f,0_12px_28px_rgba(15,30,50,0.3)] transition hover:-translate-y-0.5 hover:bg-road-dark sm:bottom-6 sm:right-6"
              (click)="toggle()" aria-label="Open shop assistant">
        <span class="grid h-10 w-10 place-items-center rounded-full bg-flame">
          <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /><path d="M9 11h.01M12 11h.01M15 11h.01" /></svg>
        </span>
        <span class="hidden sm:inline">Ask our assistant</span><span class="sm:hidden">Help</span>
      </button>
    }
  `,
})
export class AssistantChat {
  private api = inject(Api);
  private router = inject(Router);
  private log = viewChild<ElementRef<HTMLElement>>('log');

  open = signal(false);
  enabled = signal<boolean | null>(null);
  busy = signal(false);
  msgs = signal<Msg[]>([]);
  draft = '';
  suggestions = SUGGESTIONS;

  constructor() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || '[]') as { role: Msg['role']; content: string }[];
      this.msgs.set(saved.map((m) => ({ ...m, lines: parse(m.content) })));
    } catch {}
  }

  toggle() {
    this.open.set(true);
    if (this.enabled() === null) this.api.get<{ enabled: boolean }>('store/assistant/').subscribe({ next: (r) => this.enabled.set(r.enabled), error: () => this.enabled.set(false) });
    this.scroll();
  }

  enter(e: KeyboardEvent) {
    if (e.shiftKey) return;
    e.preventDefault();
    this.send();
  }

  send(text = this.draft) {
    text = text.trim();
    if (!text || this.busy()) return;
    this.draft = '';
    this.push({ role: 'user', content: text, lines: parse(text) });
    this.busy.set(true);
    const history = this.msgs().filter((m) => !m.error).map(({ role, content }) => ({ role, content }));
    this.api.post<{ reply: string }>('store/assistant/', { messages: history }).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.push({ role: 'assistant', content: r.reply, lines: parse(r.reply) });
      },
      error: (e) => {
        this.busy.set(false);
        if (e.status === 503) this.enabled.set(false);
        const why = e.status === 429 ? 'Too many messages at once. Give it a minute and try again.' : apiError(e);
        this.push({ role: 'assistant', content: why, lines: parse(why), error: true });
      },
    });
  }

  reset() {
    this.msgs.set([]);
    this.save();
  }

  /** Links inside the chat stay in the shop: router navigation, chat stays open on wide screens. */
  go(e: Event, href: string) {
    if (!href.startsWith('/')) return;
    e.preventDefault();
    this.router.navigateByUrl(href);
    if (innerWidth < 640) this.open.set(false);
  }

  private push(m: Msg) {
    this.msgs.update((l) => [...l, m]);
    this.save();
    this.scroll();
  }

  private save() {
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify(this.msgs().filter((m) => !m.error).slice(-20).map(({ role, content }) => ({ role, content }))));
    } catch {}
  }

  private scroll() {
    setTimeout(() => {
      const el = this.log()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
