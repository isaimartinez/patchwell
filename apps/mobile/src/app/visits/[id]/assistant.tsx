import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, ApiError, isNetworkError } from '@/api/client';
import type { AssistantReply, ChangeDraft, OfferedDays, ProposalOption, Visit } from '@/api/types';
import { Button } from '@/components/action-button';
import { AskPersonSheet } from '@/components/ask-person-sheet';
import { ChatBlocks } from '@/components/blocks';
import { ChatBubble, WorkingBubble } from '@/components/chat-bubble';
import { Composer } from '@/components/composer';
import { DayChoices } from '@/components/day-choices';
import { DraftCard, DraftDone } from '@/components/draft-card';
import { Enter } from '@/components/enter';
import { OfflineBanner } from '@/components/offline-banner';
import { LoadFailed, Note, type Tone } from '@/components/screen-state';
import { Suggestions } from '@/components/suggestions';
import { TopBar } from '@/components/top-bar';
import { hapticPicked } from '@/haptics';
import { queryClient, useOnline, waitsForSignal } from '@/query';
import { useReducedMotion } from '@/theme/reduced-motion';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { paneColumn } from '@/theme/use-wide';
import { noAnswer, stillStands, useChange } from '@/visits/use-change';

/** One thing in the chat, in the order it happened. */
type Entry =
  | { kind: 'message'; key: string; from: 'customer' | 'assistant'; body: string }
  | { kind: 'draft'; key: string; draft: ChangeDraft }
  | { kind: 'handed'; key: string }
  | { kind: 'down'; key: string };

/** What the API answered to the customer's tap on a draft. */
type Outcome =
  | { kind: 'confirmed'; visit: Visit }
  | { kind: 'discarded'; draft: ChangeDraft }
  | { kind: 'stale' }
  | { kind: 'taken'; sentence: string }
  | { kind: 'closed'; title: string };

const greeting = 'Which day works better for you?';
const handedSentence = 'A person will read this chat. You won’t have to repeat it.';
const downSentence =
  'I can’t answer right now. Nothing has changed, and you can do this without me.';
const staleSentence =
  'This visit changed after I wrote that, so the change no longer applies. Tell me again which day works.';
/** Notices after which the visit no longer stands on its date (rows 12 and 13). */
const overNotices: ReadonlySet<string> = new Set(['date_passed', 'completed', 'cancelled']);
const offStart = 'You can’t write to the assistant about this visit now.';

/**
 * Says only what is known. The date that stands is the visit's as the API sent it, so it is true
 * after a confirmed draft. When the API says the visit is over, its notice says so instead. While a
 * change has no answer, whether the date moved is not known, so no date is named.
 */
const offSentence = (visit: Visit, unsure: boolean) => {
  if (unsure) return `${offStart} You can do this without it.`;
  if (visit.notice && overNotices.has(visit.notice.code))
    return `${offStart} ${visit.notice.label}.`;
  return `${offStart} Your ${visit.scheduled_date.label} visit stands, and you can do this without it.`;
};

/** The wait a 429 sent, in words. */
function waitWords(seconds: number | null) {
  const words = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`;
  if (seconds === null) return 'Try again later.';
  if (seconds < 60) return `Try again in ${words(seconds, 'second')}.`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `Try again in ${words(minutes, 'minute')}.`;
  return `Try again in ${words(Math.ceil(seconds / 3600), 'hour')}.`;
}

/** Why a message was not answered. A 503 is not here: it is the "Not available" entry. */
function sendFailure(error: unknown): { tone: Tone; text: string } {
  if (error instanceof ApiError && error.status === 429) {
    return {
      tone: 'wait',
      text: `Too many messages for now, so that one wasn’t sent. Nothing has changed. ${waitWords(error.retryAfter)}`,
    };
  }
  if (isNetworkError(error)) {
    return {
      tone: 'bad',
      text: 'We didn’t hear back. Nothing has changed. Send it again when you’re ready.',
    };
  }
  return { tone: 'bad', text: 'We couldn’t send that. Nothing has changed. Try again.' };
}

/**
 * The scheduling assistant for one visit. It prepares a change; only the customer's tap on the
 * draft moves the visit, and only the visit the confirm returns is drawn as moved. The API says
 * whether the customer can write (`message_assistant`) and writes every label of the draft.
 */
export default function AssistantScreen() {
  // `ask` is a suggestion tapped on the list (#64): it is written in, never sent on its own.
  const { id, ask } = useLocalSearchParams<{ id: string; ask?: string }>();
  const { colors } = useTheme();
  const online = useOnline();
  const reduced = useReducedMotion();
  const scroll = useRef<ScrollViewInstance>(null);

  const visit = useQuery({ queryKey: ['visit', id], queryFn: () => api.getVisit(id) });
  const chat = useQuery({
    queryKey: ['assistant', id],
    queryFn: () => api.assistantMessages(id),
    // Read once each time the chat opens. What happens after that is added on screen, so a later
    // read never draws a message twice.
    staleTime: Infinity,
    gcTime: 0,
  });

  // What happened since the chat loaded.
  const [added, setAdded] = useState<Entry[]>([]);
  // The draft the customer can answer now: undefined until a reply says, then the reply's.
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [handedHere, setHandedHere] = useState(false);
  const [text, setText] = useState(ask ?? '');
  const [failure, setFailure] = useState<{ tone: Tone; text: string } | null>(null);
  const [sheet, setSheet] = useState(false);
  // The days the newest reply offers, under its message until the next answer (#71).
  const [reply, setReply] = useState<{
    key: string;
    days: OfferedDays;
    offer: string | null;
  } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  // The offer that was open when the assistant last answered: it spoke about it, so its days are
  // not asked again under that. And how many entries were in the chat when its days showed up (#71).
  const [answeredOffer, setAnsweredOffer] = useState<string | null>(null);
  const [offerAt, setOfferAt] = useState(0);
  // "Write something else", or words already started: the composer is there while the days wait.
  const [writing, setWriting] = useState((ask ?? '') !== '');
  const count = useRef(0);
  const nextKey = (prefix: string) => `${prefix}-${(count.current += 1)}`;
  // The draft a tap is answering. After no answer it stays, since the card and composer are locked.
  const acting = useRef<ChangeDraft | null>(null);

  const currentId = current === undefined ? (chat.data?.draft?.id ?? null) : current;
  const handed = (chat.data?.handed_off ?? false) || handedHere;
  const allowed = visit.data?.allowed_actions.includes('message_assistant') ?? false;

  // While the pro's offer is open, its days are the only ones the API takes, so the chat shows them
  // to tap (#71). They come at the end of what was said by then.
  const proposal = visit.data?.allowed_actions.includes('accept_proposal')
    ? visit.data.proposal
    : null;
  const offerId = proposal?.id ?? null;
  const [seenOffer, setSeenOffer] = useState(offerId);
  if (offerId !== seenOffer) {
    setSeenOffer(offerId);
    setOfferAt(added.length);
  }
  const offer = allowed && currentId === null && offerId !== answeredOffer ? proposal : null;
  // Days from before an offer opened or closed are no longer the ones that can be picked.
  const choice = reply?.offer === offerId ? reply : null;
  const daysWait = choice !== null || offer !== null;

  /** Words in the composer keep it in sight, whatever days show up. */
  const write = (words: string) => {
    setText(words);
    setWriting(true);
  };
  const append = (...entries: Entry[]) => setAdded((list) => [...list, ...entries]);
  const settle = (draft: ChangeDraft, outcome: Outcome) => {
    setOutcomes((all) => ({ ...all, [draft.id]: outcome }));
    setCurrent(null);
    // An older message that failed said "Nothing has changed", which may stop being true here (#71).
    setFailure(null);
    // The offer is still open, so its days are asked for again, after what just happened.
    if (outcome.kind !== 'confirmed') {
      setAnsweredOffer(null);
      setOfferAt(added.length);
    }
  };

  const confirm = useChange(
    id,
    // One move at a time: the visit screen's "Change the date" waits for this one too.
    'move',
    (draft: ChangeDraft, key) => api.confirmDraft(draft.id, key),
    {
      onDone: (moved) => {
        queryClient.setQueryData(['visit', id], moved);
        void queryClient.invalidateQueries({ queryKey: ['visits'] });
        if (acting.current) settle(acting.current, { kind: 'confirmed', visit: moved });
      },
      onClosed: (title, error) => {
        const draft = acting.current;
        if (!draft) return;
        if (error.code === 'visit_changed' || error.code === 'draft_closed') {
          settle(draft, { kind: 'stale' });
        } else if (error.code === 'option_unavailable') {
          const stands = error.visit?.scheduled_date.label ?? draft.from.label;
          settle(draft, {
            kind: 'taken',
            sentence: `${draft.to.label} was just taken, so nothing changed. ${stands} still stands. Which other day works?`,
          });
        } else {
          settle(draft, { kind: 'closed', title });
        }
      },
    },
  );
  const discard = useChange(
    id,
    null,
    (draft: ChangeDraft, key) => api.discardDraft(draft.id, key),
    {
      onDone: (closed) => {
        if (acting.current) settle(acting.current, { kind: 'discarded', draft: closed });
      },
      onClosed: (title, error) => {
        const draft = acting.current;
        if (!draft) return;
        if (error.code === 'visit_changed' || error.code === 'draft_closed') {
          settle(draft, { kind: 'stale' });
        } else {
          settle(draft, { kind: 'closed', title });
        }
      },
    },
  );
  const handoff = useChange(id, null, (_: void, key) => api.requestPerson(id, key), {
    onDone: () => {
      setSheet(false);
      if (!handed) {
        setHandedHere(true);
        append({ kind: 'handed', key: nextKey('handed') });
      }
    },
    onClosed: (title) => {
      setSheet(false);
      setFailure({ tone: 'bad', text: title });
    },
  });

  const send = useMutation({
    mutationFn: ({ body }: { body: string; key: string; tapped: boolean }) =>
      api.sendAssistantMessage(id, body),
    // A message has no key, so it is never sent twice on its own: the customer sends it again.
    retry: false,
    onSuccess: (answer: AssistantReply) => {
      const next: Entry[] = [];
      const replyKey = nextKey('reply');
      if (answer.reply.trim() !== '') {
        next.push({
          kind: 'message',
          key: replyKey,
          from: 'assistant',
          body: answer.reply,
        });
      }
      // The reply sends the draft waiting now. Only a draft never seen here gets a card: one already
      // drawn keeps its place, and one already answered keeps its outcome.
      if (answer.draft && !seenDrafts.has(answer.draft.id)) {
        next.push({ kind: 'draft', key: nextKey('draft'), draft: answer.draft });
        confirm.mutation.reset();
        discard.mutation.reset();
      }
      if (answer.handed_off && !handed) {
        next.push({ kind: 'handed', key: nextKey('handed') });
        setHandedHere(true);
      }
      const days = answer.offered_days;
      setReply(days && days.options.length > 0 ? { key: replyKey, days, offer: offerId } : null);
      setAnsweredOffer(offerId);
      setPicked(null);
      // A message already started stays in sight.
      setWriting(text !== '');
      setCurrent(answer.draft && !outcomes[answer.draft.id] ? answer.draft.id : null);
      append(...next);
    },
    onError: (error, { body, key, tapped }) => {
      setPicked(null);
      if (error instanceof ApiError && error.status === 503) {
        setReply(null);
        setAnsweredOffer(offerId);
        append({ kind: 'down', key: nextKey('down') });
        // The assistant may have been switched off: the visit's actions say whether it still can be
        // written to, and the screen follows them.
        void queryClient.invalidateQueries({ queryKey: ['visit', id] });
        return;
      }
      // Not answered: the message goes back to the composer, ready to send again.
      setAdded((list) => list.filter((entry) => entry.key !== key));
      // A day that was tapped is still there to tap.
      if (!tapped) setText((now) => (now === '' ? body : now));
      setFailure(sendFailure(error));
    },
  });

  // A tap on a draft or a handoff is out, or got no answer: a new message could replace the draft
  // that tap is about.
  const changeOut =
    confirm.mutation.isPending ||
    discard.mutation.isPending ||
    confirm.unanswered ||
    discard.unanswered ||
    handoff.mutation.isPending;
  const canSend = online && allowed && !send.isPending && !changeOut;

  const say = (body: string, tapped = false) => {
    const key = nextKey('mine');
    setFailure(null);
    append({ kind: 'message', key, from: 'customer', body });
    send.mutate({ body, key, tapped });
  };
  const submit = () => {
    const body = text.trim();
    if (body === '' || !canSend) return;
    setText('');
    say(body);
  };
  /** A day tapped in the chat goes out as the customer's message. The draft card still confirms it. */
  const pickDay = (day: ProposalOption) => {
    if (!canSend) return;
    hapticPicked();
    setPicked(day.id);
    say(day.label, true);
  };

  const back = () => router.dismissTo({ pathname: '/visits/[id]', params: { id } });

  const loaded: Entry[] = chat.data
    ? [
        ...chat.data.messages.map((message): Entry => ({
          kind: 'message',
          key: `m-${message.id}`,
          from: message.role,
          body: message.body,
        })),
        ...(chat.data.draft
          ? [{ kind: 'draft', key: `d-${chat.data.draft.id}`, draft: chat.data.draft } as const]
          : []),
        ...(chat.data.handed_off ? [{ kind: 'handed', key: 'handed' } as const] : []),
      ]
    : [];
  const written = [...loaded, ...added].some((entry) => entry.kind === 'message');
  const seenDrafts = new Set(
    [...loaded, ...added].flatMap((entry) => (entry.kind === 'draft' ? [entry.draft.id] : [])),
  );

  /** "Pick a date yourself" and "Ask for a person": the buttons that do the same job. */
  const ownWay = (now: Visit) => {
    const canMove = now.allowed_actions.includes('change_date');
    const person = {
      allowed: now.allowed_actions.includes('request_person'),
      blocked: now.blocked_actions.find((action) => action.action === 'request_person'),
    };
    return (
      <View style={styles.column}>
        <Button
          label="Pick a date yourself"
          variant="main"
          disabled={!online}
          onPress={() =>
            // While a proposal is open, its dates are on the visit, not in the picker.
            canMove ? router.push({ pathname: '/visits/[id]/move', params: { id } }) : back()
          }
        />
        {handed ? (
          <Button label="A person has this visit" disabled />
        ) : (
          (person.allowed || person.blocked) && (
            <Button
              label="Ask for a person"
              disabled={!person.allowed || !online}
              reason={person.blocked?.label}
              onPress={() => {
                handoff.mutation.reset();
                setSheet(true);
              }}
            />
          )
        )}
      </View>
    );
  };

  const outcomeOf = (outcome: Outcome, draft: ChangeDraft): ReactNode => {
    switch (outcome.kind) {
      case 'confirmed':
        return <DraftDone visit={outcome.visit} from={draft.from} />;
      case 'discarded':
        return (
          <Text style={[styles.small, { color: colors.textMuted }]}>
            {`You turned this change down. ${outcome.draft.from.label} stays.`}
          </Text>
        );
      case 'stale':
        return <Note tone="wait">{staleSentence}</Note>;
      case 'taken':
        return <ChatBubble from="assistant">{outcome.sentence}</ChatBubble>;
      case 'closed':
        return <Note tone="bad">{outcome.title}</Note>;
    }
  };

  const cardFailure = (now: Visit) => {
    if (confirm.mutation.isPending || discard.mutation.isPending) return null;
    if (confirm.unanswered || discard.unanswered) return noAnswer;
    if (confirm.mutation.isError || discard.mutation.isError) return stillStands(now);
    return null;
  };

  const contentOf = (entry: Entry, now: Visit, fresh: boolean): ReactNode => {
    switch (entry.kind) {
      case 'message':
        if (allowed && entry.key === choice?.key) {
          return (
            <View style={styles.column}>
              <ChatBubble from={entry.from}>{choice.days.reply}</ChatBubble>
              <DayChoices
                days={choice.days.options}
                picked={picked}
                disabled={!canSend}
                onPick={pickDay}
              />
            </View>
          );
        }
        return <ChatBubble from={entry.from}>{entry.body}</ChatBubble>;
      case 'handed':
        return <Note tone="ok">{handedSentence}</Note>;
      case 'down':
        return (
          <View style={styles.column}>
            <ChatBubble from="assistant">{downSentence}</ChatBubble>
            {/* Switched off, the same buttons are under the chat, once. */}
            {allowed ? ownWay(now) : null}
          </View>
        );
      case 'draft': {
        const outcome = outcomes[entry.draft.id];
        // The outcome rises in where the card was, as any new entry does.
        if (outcome) {
          return (
            <Enter key={`outcome-${entry.draft.id}`} testID="outcome-enter">
              {outcomeOf(outcome, entry.draft)}
            </Enter>
          );
        }
        // A newer draft replaced this one, or it closed: only the one waiting now has a card.
        if (entry.draft.id !== currentId || entry.draft.status !== 'pending') return null;
        // The card fades out when it is replaced or answered. One loaded with the chat is in place.
        return (
          <Enter key={`card-${entry.draft.id}`} testID="draft-card-enter" still={!fresh} exit>
            <DraftCard
              draft={entry.draft}
              saving={confirm.mutation.isPending}
              offline={!online}
              disabled={!online || send.isPending || discard.mutation.isPending}
              confirmLocked={discard.unanswered}
              discardLocked={confirm.unanswered}
              failure={cardFailure(now)}
              onConfirm={() => {
                acting.current = entry.draft;
                confirm.send(entry.draft);
              }}
              onDiscard={() => {
                acting.current = entry.draft;
                discard.send(entry.draft);
              }}
            />
          </Enter>
        );
      }
    }
  };

  let body;
  if (chat.data && visit.data) {
    const now = visit.data;
    const shown = (entries: Entry[], fresh: boolean) =>
      entries.map((entry) => {
        const content = contentOf(entry, now, fresh);
        if (content === null) return null;
        // A draft brings its own keyed motion: the card in and out, then its outcome. It sits right
        // in the column, so the card itself is what unmounts and its exit plays.
        if (entry.kind === 'draft') return content;
        // What was there when the chat opened fades in with it; what happens next rises in.
        return fresh ? (
          <Enter key={entry.key}>{content}</Enter>
        ) : (
          <View key={entry.key}>{content}</View>
        );
      });
    // One list, so what is on screen keeps its place and plays no motion when the days join it.
    const happened = shown(added, true);
    if (offer) {
      const Wrap = offerAt > 0 ? Enter : View;
      happened.splice(
        offerAt,
        0,
        <Wrap key={`offer-${offer.id}`} style={styles.column}>
          <ChatBubble from="assistant">
            {`${offer.title}. ${
              offer.options.length > 1
                ? 'Which of these days works for you?'
                : 'Does this day work for you?'
            }`}
          </ChatBubble>
          <DayChoices days={offer.options} picked={picked} disabled={!canSend} onPick={pickDay} />
        </Wrap>,
      );
    }
    body = (
      <Enter kind="fade" style={styles.column}>
        <Text style={[styles.small, { color: colors.textMuted }]}>
          {`About your visit on ${now.scheduled_date.label}. It can prepare a change. You confirm it.`}
        </Text>
        <OfflineBanner updatedAt={chat.dataUpdatedAt} />
        {allowed && !written && !offer ? (
          <View style={styles.column}>
            <ChatBubble from="assistant">{greeting}</ChatBubble>
            {/* A tap writes the words in; the customer still sends them (#64). */}
            <Suggestions onPick={write} disabled={!online} />
          </View>
        ) : null}
        {shown(loaded, false)}
        {happened}
        {/* It fades out as the reply arrives. */}
        {send.isPending ? (
          <Enter exit testID="working-enter">
            <WorkingBubble />
          </Enter>
        ) : null}
        {failure ? <Note tone={failure.tone}>{failure.text}</Note> : null}
        {allowed ? null : (
          <View style={styles.column}>
            <Note tone="off">{offSentence(now, confirm.unanswered || discard.unanswered)}</Note>
            {ownWay(now)}
          </View>
        )}
      </Enter>
    );
  } else if (waitsForSignal(chat, online) || waitsForSignal(visit, online)) {
    body = <Note tone="off">You’re offline. Your chat shows up when you have signal.</Note>;
  } else if (chat.isPending || visit.isPending) {
    body = <ChatBlocks label="Loading your chat" />;
  } else if (
    [chat.error, visit.error].some((error) => error instanceof ApiError && error.status === 404)
  ) {
    // Missing, or someone else's: the API answers both the same way, and retrying will not help.
    body = (
      <View style={styles.column}>
        <Note tone="off">This visit isn’t available.</Note>
        <Button
          label="Back to your visits"
          variant="main"
          onPress={() => router.replace('/visits')}
        />
      </View>
    );
  } else if (chat.error instanceof ApiError && chat.error.status === 403) {
    body = (
      <View style={styles.column}>
        <Note tone="off">{chat.error.title}</Note>
        <Button label="Back to the visit" variant="main" onPress={back} />
      </View>
    );
  } else {
    body = (
      <LoadFailed
        message="We couldn’t load your chat. Nothing about your visit has changed."
        onRetry={() => {
          if (visit.isError) void visit.refetch();
          if (chat.isError) void chat.refetch();
        }}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <SafeAreaView
        style={styles.screen}
        aria-hidden={sheet}
        importantForAccessibility={sheet ? 'no-hide-descendants' : 'auto'}
      >
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            ref={scroll}
            testID="chat-scroll"
            // With the keyboard open, the first tap on a button reaches the button.
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scroll}
            // The newest message stays in view. With reduced motion it jumps instead of scrolling.
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: !reduced })}
          >
            <TopBar back={{ label: 'Visit', onPress: back }} />
            <Text style={[styles.title, { color: colors.text }]} role="heading">
              Assistant
            </Text>
            {body}
          </ScrollView>
          {chat.data && visit.data && allowed ? (
            <View style={styles.footer}>
              {online ? null : (
                <Text style={[styles.small, { color: colors.textMuted }]}>
                  Writing needs signal.
                </Text>
              )}
              {daysWait && !writing ? (
                <Button
                  label="Write something else"
                  variant="quiet"
                  disabled={!online || send.isPending}
                  onPress={() => setWriting(true)}
                />
              ) : (
                <Composer
                  focused={daysWait && writing && text === ''}
                  value={text}
                  placeholder={
                    written || offer ? 'Write a message' : 'For example: the weekend is better'
                  }
                  editable={online}
                  canSend={canSend}
                  onChange={write}
                  onSend={submit}
                />
              )}
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
      <AskPersonSheet
        visible={sheet}
        sending={handoff.mutation.isPending}
        failed={handoff.mutation.isError}
        online={online}
        withChat
        onConfirm={() => handoff.send()}
        onClose={() => setSheet(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { ...paneColumn, gap: space.lg, paddingHorizontal: space.xl, paddingBottom: space.xl },
  column: { gap: space.lg },
  footer: { ...paneColumn, gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md },
  title: { ...type.title },
  small: { ...type.small },
});
