'use strict';
/*
 * One turn's input: the person's words (typed, or transcribed from their voice), a sound clip the model can hear (an
 * engine sound, or the sound of a video), photos and video frames. Everything the person sends is wrapped in tags and
 * called DATA in the system prompt.
 *
 * Media never goes into the stored thread (a minute of audio is ~2.5 MB): the stored message is text and says what was
 * attached, and the request that carries the media adds it back for its own model calls (withMedia). Later turns see
 * what the model said about it, not the media itself.
 */
const crypto = require('crypto');
const { HumanMessage } = require('@langchain/core/messages');

const esc = (s) => String(s || '').replace(/[<>]/g, (c) => (c === '<' ? '‹' : '›'));

/**
 * @param {object} t { text, via: 'text'|'voice', clip: { data, seconds, kind: 'audio'|'video' } | null, clipTranscript,
 *   images: [{ type, data }], mediaKind, evidence: { kind, what } | null, safety: string | null, context: string }
 * @returns {{ message: HumanMessage, media: { id, blocks } | null }}
 */
function humanMessage(t) {
  const lines = [];
  const words = String(t.text || '').trim();
  if (words) lines.push(`<message via="${t.via === 'voice' ? 'voice' : 'text'}">${esc(words)}</message>`);
  const att = [];
  if (t.clip) att.push(t.clip.kind === 'video' ? `the sound of a video (${t.clip.seconds} s)` : `a sound recording (${t.clip.seconds} s)`);
  const imgs = (t.images || []).length;
  if (imgs) att.push(t.mediaKind === 'video' ? `${imgs} frame(s) from that video` : `${imgs} photo(s)`);
  if (att.length) lines.push(`<attachments>${att.join(' · ')}${t.evidence ? ` — sent for your request: ${esc(t.evidence.what)}` : ''} (attached to this message only while you answer it)</attachments>`);
  if (t.clipTranscript) lines.push(`<speech_in_recording>${esc(t.clipTranscript)}</speech_in_recording>`);
  if (t.offer) lines.push(`<offer_accepted kind="${t.offer.kind}"${t.offer.code ? ` code="${esc(t.offer.code)}"` : ''}${t.offer.qty ? ` qty="${t.offer.qty}"` : ''}>They tapped the next step you offered: do it now with these details.</offer_accepted>`);
  if (!words && !att.length) lines.push('<message via="text">(empty)</message>');
  if (t.safety) lines.push(`<safety_alert>${t.safety}</safety_alert>`);
  if (t.context) lines.push(`<app_context>${t.context}</app_context>`);
  const id = 'hm-' + crypto.randomUUID();
  const blocks = [];
  if (t.clip) blocks.push({ type: 'audio', mimeType: 'audio/wav', data: t.clip.data });
  for (const im of t.images || []) blocks.push({ type: 'image', mimeType: im.type || 'image/jpeg', data: im.data });
  return { message: new HumanMessage({ id, content: lines.join('\n') }), media: blocks.length ? { id, blocks } : null };
}

/** The messages for a model call, with this request's media attached to its own message. */
function withMedia(messages, media) {
  if (!media) return messages;
  return messages.map((m) => (HumanMessage.isInstance(m) && m.id === media.id && typeof m.content === 'string'
    ? new HumanMessage({ id: m.id, content: [{ type: 'text', text: m.content }, ...media.blocks] }) : m));
}

/** For a model that cannot hear: the audio becomes a note (the transcript, if any, is already in the text). */
function withoutAudio(messages) {
  return messages.map((m) => {
    if (!HumanMessage.isInstance(m) || !Array.isArray(m.content) || !m.content.some((b) => b && b.type === 'audio')) return m;
    return new HumanMessage({ id: m.id, content: [...m.content.filter((b) => !b || b.type !== 'audio'), { type: 'text', text: '<note>A sound recording was attached, but the model answering now cannot hear audio. Use the speech transcript if there is one; otherwise ask the person to describe the sound.</note>' }] });
  });
}

module.exports = { humanMessage, withMedia, withoutAudio };
