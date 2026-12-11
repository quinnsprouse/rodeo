import { defineRule } from "vite-plus/lint/plugins";

const pressesThatNeedAPerson = { type: "submit", variant: "destructive" };
const mark = "data-agent-confirm";
const safeMark = "agentMayPress";
const opaque = Symbol("opaque");
const notText = Symbol("not text");

function keyName(key) {
  if (key.type === "JSXIdentifier" || key.type === "Identifier") return key.name;
  if (key.type === "Literal" && typeof key.value === "string") return key.value;
  return null;
}

function textOf(expression) {
  if (expression === null || expression === undefined) return notText;
  if (expression.type === "Literal") {
    return typeof expression.value === "string" ? expression.value : notText;
  }
  if (expression.type === "TemplateLiteral") {
    const fixed = expression.quasis.map((quasi) => quasi.value.cooked ?? "").join("");
    return expression.expressions.length === 0 || fixed.trim() !== "" ? fixed : opaque;
  }
  if (expression.type === "Identifier" && expression.name === "undefined") return notText;
  if (expression.type === "JSXExpressionContainer") return textOf(expression.expression);
  if (expression.type === "JSXEmptyExpression") return notText;
  return opaque;
}

function propsOf(attribute) {
  if (attribute.type === "JSXAttribute" && attribute.name.type === "JSXIdentifier") {
    return [{ name: attribute.name.name, value: textOf(attribute.value) }];
  }
  if (attribute.type === "JSXSpreadAttribute" && attribute.argument.type === "ObjectExpression") {
    return attribute.argument.properties.map((property) =>
      property.type === "Property" && !property.computed && keyName(property.key) !== null
        ? { name: keyName(property.key), value: textOf(property.value) }
        : { name: null, value: opaque },
    );
  }
  if (attribute.type === "JSXSpreadAttribute") return [{ name: null, value: opaque }];
  return [];
}

function lastProp(props, name) {
  return props.findLast((prop) => prop.name === name || prop.name === null);
}

function isSentence(value) {
  return value === opaque || (typeof value === "string" && value.trim() !== "");
}

function isComponent(node) {
  return node.name.type !== "JSXIdentifier" || /^[A-Z]/.test(node.name.name);
}

function problemWith(node) {
  if (node.attributes.length === 0) return null;
  const props = node.attributes.flatMap(propsOf);
  const pressedBy = Object.entries(pressesThatNeedAPerson).filter(([name, value]) =>
    props.some((prop) => prop.name === name && prop.value === value),
  );
  if (pressedBy.length === 0) return null;
  const destructive = pressedBy.some(([name]) => name === "variant");
  const confirm = lastProp(props, mark);
  const safe = isComponent(node) ? lastProp(props, safeMark) : null;
  if (confirm?.name === mark) return isSentence(confirm.value) ? null : "blank";
  if (safe?.name === safeMark && !destructive) return isSentence(safe.value) ? null : "blank";
  const marked = props.some(
    (prop) => prop.name === mark || (safe && !destructive && prop.name === safeMark),
  );
  if (marked) return "overridden";
  const mayPress = isComponent(node) && props.some((prop) => prop.name === safeMark);
  return destructive && mayPress ? "destructiveMayPress" : "unmarked";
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
        'A browser agent can press this control through WebMCP, and a submit sends while a destructive action deletes. Add {{mark}}="what it does", such as {{mark}}="Sends your message to the team", and the agent bridge leaves the press to a person. If an agent may press a submit alone, such as a search, give the Button {{safeMark}}="why" instead.',
      blank:
        'This control needs a person, and an empty {{mark}} or {{safeMark}} says nothing. Write what the press does, such as {{mark}}="Deletes your account", as a string the code can see.',
      overridden:
        "A spread after the mark can replace it, so an agent could press this alone. Put {{mark}} or {{safeMark}} after the last spread.",
      destructiveMayPress:
        'A destructive press always needs a person, so {{safeMark}} cannot exempt it. Add {{mark}}="what it does" instead.',
    },
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const messageId = problemWith(node);
        if (messageId === null) return;
        context.report({ node, messageId, data: { mark, safeMark } });
      },
    };
  },
});
