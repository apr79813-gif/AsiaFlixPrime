export const onRequestPost = async (context: { request: Request }) => {
  const update = ((await context.request.json().catch(() => ({}))) || {}) as Record<string, unknown>;
  const msg = (update.message || update.edited_message || update.channel_post) as
    | Record<string, unknown>
    | undefined;

  const msgText = typeof msg?.text === 'string' ? msg.text.trim() : '';
  const isEmptyOrSpam =
    !msgText ||
    /^request\s*:\s*["'""']*\s*$/i.test(msgText) ||
    /^request\s*sent!?$/i.test(msgText);

  if (
    !msg ||
    msg.new_chat_members ||
    msg.left_chat_member ||
    msg.group_chat_created ||
    msg.supergroup_chat_created ||
    msg.channel_chat_created ||
    msg.pinned_message ||
    isEmptyOrSpam
  ) {
    return Response.json({ ok: true, ignored: true }, { status: 200 });
  }

  return Response.json({ ok: true, received: true }, { status: 200 });
};
