# What actually decides the next step in an AI agent?

Discussions about AI agents often use one word for several different jobs. A
model chooses a next step; a program carries it out; the result goes back to the
model. Keeping those roles separate makes an agent easier to understand, test,
and limit.

## A chat reply is not the same as an action

A chat interface can return text without changing anything outside the
conversation. In an agent, a decision is connected to tools that can affect a
program, a file, or a game. The loop matters: a tool reports what happened, and
the model uses that report to choose another step.

This is a useful simplification rather than a complete definition. The details
depend on the system, but the distinction is practical: a convincing sentence
does not prove that an action succeeded.

## A worked example from a game

A beginner lesson on GELATO uses a Minecraft assistant as an example. The model
receives a text description of the situation and repeatedly selects from a
provided list of next steps. It does not receive pixels from the screen or
press keys itself. Separate game programs handle navigation, movement, block
breaking, and crafting.

That boundary matters. The example is not evidence that a model can play any
game from an image. It shows a narrower arrangement: the model makes choices
from text, while ordinary software executes the selected action and returns a
result.

## Three questions worth asking

When you inspect an agent, separate the following:

1. **Decision:** what options did the model have, and what information did it
   receive?
2. **Action:** which program performed the selected step, and with what
   permissions?
3. **Feedback:** what result came back, and was it enough to judge the next
   step?

This framing is useful for debugging and evaluation. If a task failed, the
cause may be a poor choice, a tool that did not work, or a misleading result
passed back to the model. Testing only the final text can hide which part was
responsible.

It also separates capability from permission. A model may be capable of
selecting a step without being allowed to execute it. The software around the
model can require confirmation, restrict the available tools, or stop before an
irreversible action.

## A short exercise

Choose a familiar task, such as packing for a trip. Make two columns: decisions
and actions. Put at least three entries in each.

- A decision is a choice, such as what to pack first or what to do if the bag
  is too small.
- An action is something a tool can perform from an instruction, such as
  opening a checklist, adding an item, or weighing the bag.
- If an item says "think" or "choose", move it to the decisions column.

Then draw the loop: a decision leads to an action, the action returns a result,
and the result informs the next decision. Mark any step that should require
human confirmation.

The free lesson [How an AI agent is built: who decides and who acts](https://gelato.education/free/kak-ustroen-ii-agent)
walks through the game example and this exercise. The lesson is in Russian, is
available without a chat account, and does not require programming experience.

---

Verification: проверено 15.12. I opened the DEV Community Terms of Service at
`https://dev.to/terms` (HTTP 200) and read section 11, **Content Policy**, which
requires on-topic, high-quality posts that are not designed primarily for
promotion or backlinks, and says posts must contain substantial content rather
than merely reference an external link. I also opened the free lesson URL
linked above (HTTP 200); its displayed heading was "Как устроен ИИ-агент: кто
решает, а кто делает". Nothing was submitted, and no account was created.
