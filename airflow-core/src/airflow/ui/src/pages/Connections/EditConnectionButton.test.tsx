/*!
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import i18n from "src/i18n/config";
import { Wrapper } from "src/utils/Wrapper";
import { formatJsonText } from "src/utils/formatJsonText";

import adminLocale from "../../../public/i18n/locales/en/admin.json";
import EditConnectionButton from "./EditConnectionButton";
import {
  connection,
  type connectionMeta,
  expectExtraUpdate,
  openChoices,
  mutate,
  save,
} from "./EditConnectionButton.test.setup";

vi.mock("openapi/queries", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useConnectionServicePatchConnection: () => ({ isPending: false, mutate }),
}));

let provider: Parameters<typeof connectionMeta>[0];

vi.mock("src/queries/useConnectionTypeMeta", async () => {
  const { connectionMeta } = await import("./EditConnectionButton.test.setup");

  return {
    useConnectionTypeMeta: () => connectionMeta(provider),
  };
});
vi.mock(
  "src/components/JsonEditor",
  async () => (await import("./EditConnectionButton.test.setup")).jsonEditorMock,
);
vi.mock("src/queries/useConfig.tsx", () => ({ useConfig: () => false }));

const editorView = (extra = connection.extra, host = connection.host) => (
  <EditConnectionButton connection={{ ...connection, extra, host }} disabled={false} />
);
const openEditor = (extra = connection.extra) => {
  render(editorView(extra), { wrapper: Wrapper });
  fireEvent.click(screen.getByRole("button"));

  return screen.findByDisplayValue("old");
};

describe("EditConnectionButton", () => {
  it.each(["{}", "", '{"region":"us"}'])(
    "keeps the requested Extra after repairing malformed JSON with %s",
    async (value) => {
      provider = { regionDefault: "eu", withRegionField: true };
      await openEditor("broken");
      const input = await screen.findByDisplayValue("broken");

      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
      await screen.findByDisplayValue(value.includes("us") ? "us" : "eu");
      await save();
      expectExtraUpdate(formatJsonText(value || "{}"));
    },
  );
  it("clears invalid provider fields when switching connection types", async () => {
    provider = { withAccountField: true };
    await openEditor("{}");
    const input = await screen.findByRole("spinbutton");

    fireEvent.change(input, { target: { value: "1.5" } });
    fireEvent.blur(input);
    expect(input).toHaveValue(1.5);
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    fireEvent.click(await screen.findByText("Other"));
    await save();
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ updateMask: ["conn_type"] }));
  });
  beforeEach(() => {
    mutate.mockClear();
    provider = {};
    i18n.addResourceBundle("en", "admin", adminLocale, true, true);
  });

  it.each([connection.extra, '{"region":"eu"}', "", null])(
    "only updates description for extra %s",
    async (extra) => {
      const description = await openEditor(extra);

      fireEvent.change(description, { target: { value: "new" } });
      await save();

      expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ updateMask: ["description"] }));
    },
  );

  it("keeps Save disabled after formatting and blurring unchanged JSON", async () => {
    await openEditor();
    fireEvent.click(screen.getByText("Extra Fields JSON"));
    fireEvent.blur(await screen.findByLabelText("extra"));
    expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
  });

  it.each(["", null, "{}"])("keeps provider defaults out of an empty extra (%s)", async (extra) => {
    provider = { withRegionField: true };
    const description = await openEditor(extra);

    expect(document.querySelector<HTMLInputElement>("#element_region")).toHaveValue("");
    expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
    fireEvent.change(description, { target: { value: "new" } });
    await save();

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        requestBody: expect.objectContaining({ extra: undefined }) as unknown,
        updateMask: ["description"],
      }),
    );
  });

  it("does not save the provider default after reverting a field edit", async () => {
    provider = { regionDefault: "eu", withRegionField: true };
    const description = await openEditor(null);
    const region = await screen.findByDisplayValue("eu");

    fireEvent.change(region, { target: { value: "us" } });
    fireEvent.blur(region);
    await waitFor(() => expect(screen.getByRole("button", { name: /save/iu })).toBeEnabled());
    fireEvent.change(region, { target: { value: "eu" } });
    fireEvent.blur(region);
    await waitFor(() => expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled());
    fireEvent.change(description, { target: { value: "new" } });
    await save();
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ updateMask: ["description"] }));
  });

  it("saves a provider field entered into an empty extra", async () => {
    provider = { withRegionField: true };
    await openEditor(null);
    const region = document.querySelector<HTMLInputElement>("#element_region") as HTMLInputElement;

    fireEvent.change(region, { target: { value: "eu" } });
    fireEvent.blur(region);
    await save();

    expectExtraUpdate('{\n  "region": "eu"\n}');
  });

  it("includes extra when a provider field changes", async () => {
    provider = { withRegionField: true };
    await openEditor('{"account_id":1234567890123456789,"region":"eu"}');
    const region = await screen.findByDisplayValue("eu");

    fireEvent.change(region, { target: { value: "us" } });
    fireEvent.blur(region);
    await save();

    expectExtraUpdate('{\n  "region": "us",\n  "account_id": 1234567890123456789\n}');
  });

  it("does not send defaults after changing connection type", async () => {
    await openEditor(null);
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    fireEvent.click(await screen.findByText("Other"));
    await save();
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ updateMask: ["conn_type"] }));
  });

  it("lets users save a cleared inferred number without leaving the input", async () => {
    await openEditor('{"account_id":42}');
    const input = await screen.findByDisplayValue("42");

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "" } });
    expect(input).toBeInTheDocument();
    await save();
    expectExtraUpdate(formatJsonText('{"account_id":null}'));
  });

  it("prevents native stepping of an unsafe ID without blocking direct edits", async () => {
    provider = { withAccountField: true };
    await openEditor();
    const input = await screen.findByDisplayValue("1234567890123456789");

    expect(fireEvent.keyDown(input, { key: "ArrowUp" })).toBe(false);
    expect(fireEvent.keyDown(input, { key: "ArrowDown" })).toBe(false);
    expect(fireEvent.keyDown(input, { key: "ArrowLeft" })).toBe(true);
    fireEvent.change(input, { target: { value: "1234567890123456790" } });
    fireEvent.blur(input);
    await save();

    expectExtraUpdate(formatJsonText('{"account_id":1234567890123456790}'));
  });

  it("does not send a rounded provider integer after focus and blur", async () => {
    provider = { withAccountField: true };
    const description = await openEditor();
    const input = await screen.findByDisplayValue("1234567890123456789");

    fireEvent.focus(input);
    fireEvent.blur(input);
    fireEvent.change(description, { target: { value: "new" } });
    await save();
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ updateMask: ["description"] }));
  });

  it.each(["[]", '["x"]', "[12]"])(
    "preserves digits when replacing %s through the same editor",
    async (ids) => {
      await openEditor(`{"ids":${ids}}`);
      const editor = await screen.findByDisplayValue(/^\[/u);

      fireEvent.change(editor, { target: { value: "[]" } });
      expect(editor).toBeInTheDocument();
      fireEvent.change(editor, { target: { value: "[1234567890123456789]" } });
      await save();
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          requestBody: expect.objectContaining({
            extra: expect.stringContaining("1234567890123456789") as unknown,
          }) as unknown,
        }),
      );
    },
  );

  it("rejects a fraction even when its JS value rounds to an integer", async () => {
    provider = { withAccountField: true };
    const description = await openEditor('{"account_id":42}');

    fireEvent.change(description, { target: { value: "changed" } });
    const input = await screen.findByDisplayValue("42");

    fireEvent.change(input, { target: { value: "9007199254740992.5" } });
    fireEvent.blur(input);
    expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
    fireEvent.change(await screen.findByDisplayValue("9007199254740992.5"), { target: { value: "7" } });
    await save();
  });

  it.each(["1234567890123456789", '"1234567890123456789"', '{"id":1234567890123456789,"tag":"a,b"}'])(
    "preserves an existing choice %s when adding another",
    async (item) => {
      provider = { withChoices: true };
      await openEditor(`{"ids":[${item}]}`);

      expect(screen.getByText(item.replaceAll(/^"|"$/gu, ""))).toBeVisible();
      openChoices();
      fireEvent.click(await screen.findByText("One"));
      await save();

      expectExtraUpdate(formatJsonText(`{"ids":[${item},1]}`));
    },
  );

  it("keeps the original tokens without offering equivalent choices twice", async () => {
    provider = { withChoices: true };
    await openEditor('{"ids":[1.0,{"b":2,"a":1}]}');

    openChoices();
    expect(await screen.findByText("2")).toBeVisible();
    expect(screen.queryAllByRole("option")).toHaveLength(1);
    expect(screen.getByText("One")).toBeVisible();
    fireEvent.click(screen.getByText("2"));
    await save();
    expectExtraUpdate(formatJsonText('{"ids":[1.0,{"b":2,"a":1},2]}'));
  });

  it("accepts an explicit empty array for a required integer array", async () => {
    provider = { withIntegerArray: true };
    await openEditor('{"ids":[42]}');
    fireEvent.change(await screen.findByDisplayValue(/^\[/u), { target: { value: "[]" } });
    await save();
    expectExtraUpdate(formatJsonText('{"ids":[]}'));
  });

  it("checks integer array items before rounding", async () => {
    provider = { withIntegerArray: true };
    await openEditor('{"ids":[42]}');
    const input = await screen.findByDisplayValue(/^\[ 42 \]$/u);

    fireEvent.change(input, { target: { value: "[1.0000000000000001]" } });
    expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
    fireEvent.change(input, { target: { value: "[1.0,1.20e2]" } });
    await save();
  });

  it.each([false, true])("checks raw JSON for fractional integers (array: %s)", async (array) => {
    provider = { withAccountField: !array, withIntegerArray: array };
    await openEditor(array ? '{"ids":[42]}' : '{"account_id":42}');
    fireEvent.click(screen.getByText("Extra Fields JSON"));
    const json = await screen.findByDisplayValue(/"[^"]+": (?:42|\[)/u);

    fireEvent.change(json, { target: { value: array ? '{"ids":[1e-400]}' : '{"account_id":1.5}' } });
    fireEvent.blur(json);
    expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
    fireEvent.change(json, { target: { value: array ? '{"ids":[1.0]}' : '{"account_id":1.20e2}' } });
    fireEvent.blur(json);
    await save();
  });

  it.each([false, true])(
    "corrects a fractional JSON value in the provider field (array: %s)",
    async (array) => {
      provider = { withAccountField: !array, withIntegerArray: array };
      await openEditor(array ? '{"ids":[42]}' : '{"account_id":42}');
      fireEvent.click(screen.getByText("Extra Fields JSON"));
      const json = await screen.findByDisplayValue(/"[^"]+": (?:42|\[)/u);
      const entry = array ? '"ids":[1e-400]' : '"account_id":1.5';

      fireEvent.change(json, { target: { value: `{${entry},"region":"new","ref":1234567890123456789}` } });
      fireEvent.blur(json);
      expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
      const input = await screen.findByDisplayValue(array ? /^\[ 1e-400 \]$/u : "1.5");

      fireEvent.change(input, { target: { value: array ? "[7]" : "7" } });
      fireEvent.blur(input);
      await save();
      expectExtraUpdate(
        formatJsonText(
          `{${array ? '"ids":[7]' : '"account_id":7'},"region":"new","ref":1234567890123456789}`,
        ),
      );
    },
  );

  it("keeps malformed JSON until the user repairs it", async () => {
    provider = { withAccountField: true };
    await openEditor('{"account_id":42}');
    fireEvent.click(screen.getByText("Extra Fields JSON"));
    const json = await screen.findByLabelText("extra");

    fireEvent.change(json, { target: { value: '{"account_id":' } });
    fireEvent.blur(json);
    await waitFor(() => expect(screen.getByDisplayValue("42")).toBeDisabled());
    expect(json).toHaveValue('{"account_id":');
    fireEvent.change(json, { target: { value: '{"account_id":7}' } });
    fireEvent.blur(json);
    await waitFor(() => expect(screen.getByDisplayValue("7")).toBeEnabled());
    await save();
  });

  it("keeps a numeric error when a sibling field changes", async () => {
    provider = { withAccountField: true };
    await openEditor('{"account_id":42,"region":"east"}');
    const input = await screen.findByDisplayValue("42");

    fireEvent.change(input, { target: { value: "1" } });
    fireEvent.change(input, { target: { value: "1.5" } });
    fireEvent.blur(input);
    expect(input).toHaveValue(1.5);
    fireEvent.change(await screen.findByDisplayValue("east"), { target: { value: "west" } });
    expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
    fireEvent.change(await screen.findByDisplayValue("1.5"), { target: { value: "5" } });
    await save();
  });

  it("discards an invalid number draft after fixing it through JSON", async () => {
    provider = { withAccountField: true };
    await openEditor();
    const input = await screen.findByDisplayValue("1234567890123456789");

    fireEvent.change(input, { target: { value: "1.5" } });
    fireEvent.blur(input);
    fireEvent.click(screen.getByText("Extra Fields JSON"));
    const json = await screen.findByLabelText("extra");

    fireEvent.change(json, { target: { value: '{"account_id":42}' } });
    fireEvent.blur(json);
    expect(await screen.findByDisplayValue("42")).toBeInTheDocument();
    await save();
  });

  it("allows correcting malformed Extra before saving", async () => {
    await openEditor("broken");
    const editor = await screen.findByDisplayValue("broken");

    expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
    fireEvent.change(editor, { target: { value: '{"id":1234567890123456789}' } });
    fireEvent.blur(editor);
    await save();
    expectExtraUpdate(expect.stringContaining("1234567890123456789") as unknown);
  });

  it("keeps nested IDs intact when editing an inferred object", async () => {
    await openEditor('{"config":{"id":1234567890123456789,"x":1}}');
    const input = await screen.findByDisplayValue(/^\{ "id"/u);

    expect(input).toHaveValue(formatJsonText('{"id":1234567890123456789,"x":1}'));
    fireEvent.change(input, { target: { value: '{"id":1234567890123456789,"x":2}' } });
    await save();
    expectExtraUpdate(formatJsonText('{"config":{"id":1234567890123456789,"x":2}}'));
  });

  it("preserves a large ID when editing an array", async () => {
    await openEditor('{"ids":[1234567890123456789,2]}');
    const editor = await screen.findByDisplayValue(/^\[ 1234567890123456789, 2 \]$/u);

    fireEvent.change(editor, { target: { value: "[1234567890123456789,3]" } });
    await save();
    expectExtraUpdate(expect.stringContaining("1234567890123456789") as unknown);
  });

  it.each([false, true])("saves an explicit JSON default after a field edit: %s", async (edited) => {
    provider = { regionDefault: "eu", withRegionField: true };
    await openEditor(null);
    if (edited) {
      fireEvent.change(await screen.findByDisplayValue("eu"), { target: { value: "us" } });
    }
    fireEvent.click(screen.getByText("Extra Fields JSON"));
    const editor = await screen.findByLabelText("extra");

    fireEvent.change(editor, { target: { value: '{"region":"eu"}' } });
    fireEvent.blur(editor);
    await save();
    expectExtraUpdate(expect.stringContaining("eu") as unknown);
  });
  it.each([
    [true, "1234567890123456788"],
    [false, "1234567890123456788"],
    [true, "01234567890123456788"],
    [false, "01234567890123456788"],
  ] as const)("saves exact digits for declared field %s and input %s", async (declared, digits) => {
    provider = { withAccountField: declared };
    await openEditor();
    const input = await screen.findByDisplayValue("1234567890123456789");

    fireEvent.change(input, { target: { value: digits } });
    fireEvent.blur(input);
    await save();
    expectExtraUpdate('{\n  "account_id": 1234567890123456788\n}');
  });

  it("keeps large numbers when another part of extra is edited", async () => {
    await openEditor();
    fireEvent.click(screen.getByText("Extra Fields JSON"));

    const editor = await screen.findByLabelText("extra");

    expect(editor).toHaveValue('{\n  "account_id": 1234567890123456789\n}');
    fireEvent.change(editor, {
      target: { value: (editor as HTMLTextAreaElement).value.replace("}", ', "region": "eu"}') },
    });
    fireEvent.blur(editor);
    await save();

    expectExtraUpdate('{\n  "account_id": 1234567890123456789,\n  "region": "eu"\n}');
  });

  it("clears an optional array error when the field is emptied", async () => {
    provider = { withRegionField: true };
    await openEditor('{"ids":[1],"region":"eu"}');
    const ids = await screen.findByDisplayValue(/^\[/u);

    fireEvent.change(ids, { target: { value: "[" } });
    fireEvent.change(ids, { target: { value: "" } });
    fireEvent.change(await screen.findByDisplayValue("eu"), { target: { value: "us" } });
    await save();
    expectExtraUpdate(expect.stringContaining('"ids": null') as unknown);
  });

  it("restores the original integer when the user reenters the same JSON", async () => {
    provider = { withAccountField: true };
    const description = await openEditor('{"account_id":42}');
    const input = await screen.findByDisplayValue("42");

    fireEvent.change(input, { target: { value: "1.5" } });
    fireEvent.blur(input);
    fireEvent.click(screen.getByText("Extra Fields JSON"));
    const json = await screen.findByLabelText("extra");

    fireEvent.blur(json);
    expect(input).toHaveValue(1.5);
    expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
    fireEvent.change(json, { target: { value: '{"account_id":42}' } });
    fireEvent.blur(json);
    expect(await screen.findByDisplayValue("42")).toHaveValue(42);
    fireEvent.change(description, { target: { value: "new" } });
    await save();
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ updateMask: ["description"] }));
  });

  it.each([false, true])("does not restore deleted Extra when editing a sibling: %s", async (editRegion) => {
    provider = { regionDefault: "eu", withRegionField: true };
    await openEditor('{"account_id":1234567890123456789,"region":"eu"}');
    fireEvent.click(screen.getByText("Extra Fields JSON"));
    const json = await screen.findByLabelText("extra");

    fireEvent.change(json, { target: { value: "" } });
    fireEvent.blur(json);
    if (editRegion) {
      fireEvent.change(await screen.findByDisplayValue("eu"), { target: { value: "us" } });
    }
    await save();
    expectExtraUpdate(editRegion ? JSON.stringify({ region: "us" }, undefined, 2) : "{}");
  });

  it("omits unchanged malformed Extra but rejects a new invalid value", async () => {
    const description = await openEditor("broken");
    const editor = await screen.findByDisplayValue("broken");

    fireEvent.change(description, { target: { value: "new" } });
    fireEvent.change(editor, { target: { value: "[]" } });
    fireEvent.blur(editor);
    expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
    fireEvent.change(editor, { target: { value: "broken" } });
    fireEvent.blur(editor);
    await save();
    expectExtraUpdate(undefined, ["description"]);
  });
  it.each(["{}", '{"account_id":42}'])(
    "blocks invalid JSON after switching from %s to a type without defaults",
    async (initial) => {
      provider = { withAccountField: initial !== "{}" };
      await openEditor(initial);
      fireEvent.click(screen.getByText("Extra Fields JSON"));
      const input = await screen.findByLabelText("extra");

      fireEvent.change(input, { target: { value: '{"id":' } });
      fireEvent.blur(input);
      fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
      fireEvent.click(await screen.findByText("Empty"));
      expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
      const draft = await screen.findByDisplayValue('{"id":');

      fireEvent.change(draft, { target: { value: '{"region":"eu"}' } });
      fireEvent.blur(draft);
      await save();
      expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ updateMask: ["extra", "conn_type"] }));
    },
  );

  it("keeps the draft and original update mask when the list refreshes", async () => {
    const { rerender } = render(editorView("{}", "original"), { wrapper: Wrapper });

    fireEvent.click(screen.getByRole("button"));
    const description = await screen.findByDisplayValue("old");

    fireEvent.change(description, { target: { value: "changed" } });
    fireEvent.click(screen.getByText("Extra Fields JSON"));
    const input = await screen.findByLabelText("extra");

    fireEvent.change(input, { target: { value: '{"id":' } });
    fireEvent.blur(input);
    rerender(editorView("{}", "refreshed"));
    expect(screen.getByRole("button", { name: /save/iu })).toBeDisabled();
    fireEvent.change(input, { target: { value: '{"id":7}' } });
    fireEvent.blur(input);
    rerender(editorView("{}", "refreshed-again"));
    await save();
    expectExtraUpdate(formatJsonText('{"id":7}'), ["extra", "description"]);
  });

  it("shows provider fields after repairing previously malformed Extra", async () => {
    provider = { withAccountField: true };
    await openEditor("broken");
    const input = await screen.findByDisplayValue("broken");

    fireEvent.change(input, { target: { value: '{"account_id":7}' } });
    fireEvent.blur(input);
    expect(await screen.findByDisplayValue("7")).toBeEnabled();
    await save();
  });

  it.each([
    ["integer", "42", "1234567890123456789"],
    ["integer", "9007199254740993", "9007199254740992"],
    ["integer", "1234567890123456789", "1234567890123456788"],
    ["integer", "42", "9007199254740992.5", '"9007199254740992.5"'],
    ["object", '{"id":1234567890123456789,"x":1}', '{"id":1234567890123456789,"x":2}'],
    ["array", "[1234567890123456789]", "[1234567890123456788]"],
    ["object", '{"id":1.0}', '{"id":1.00}'],
  ])("preserves digits in %s or string fields when editing %s", async (type, initial, ...edit) => {
    const [value, expected = value] = edit;

    provider = { accountType: type, withAccountField: true };
    await openEditor(`{"account_id":${initial}}`);
    const input = await screen.findByDisplayValue((_, element) => element?.id === "element_account_id");

    expect(input).toHaveValue(formatJsonText(initial));
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
    await save();
    expectExtraUpdate(formatJsonText(`{"account_id":${expected}}`));
  });
});
