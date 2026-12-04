import { defineRule } from "vite-plus/lint/plugins";

const pressesThatNeedAPerson = { type: "submit", variant: "destructive" };
const mark = "data-agent-confirm";

function attributeName(attribute) {
  return attribute.type === "JSXAttribute" && attribute.name.type === "JSXIdentifier"
    ? attribute.name.name
    : null;
}

function literalValue(attribute) {
  const { value } = attribute;
  if (value?.type === "Literal") return value.value;
  if (value?.type === "JSXExpressionContainer" && value.expression.type === "Literal") {
    return value.expression.value;
  }
  return null;
}

function needsAPerson(attribute) {
  const name = attributeName(attribute);
  return name !== null && pressesThatNeedAPerson[name] === literalValue(attribute);
}

export const submitRequiresAgentConfirm = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Leave a submit or a destructive press to a person: mark the control so a browser agent cannot press it alone.",
    },
    messages: {
      unmarked:
        'A browser agent can press this control through WebMCP, and a submit sends while a destructive action deletes. Add {{mark}}="what it does", such as {{mark}}="Sends your message to the team", and the agent bridge leaves the press to a person. If an agent may press it alone, such as a search, add a file-scoped exception with its why to lint/exceptions.ts.',
    },
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const { attributes } = node;
        if (!attributes.some(needsAPerson)) return;
        if (attributes.some((attribute) => attribute.type === "JSXSpreadAttribute")) return;
        if (attributes.some((attribute) => attributeName(attribute) === mark)) return;
        context.report({ node, messageId: "unmarked", data: { mark } });
      },
    };
  },
});
