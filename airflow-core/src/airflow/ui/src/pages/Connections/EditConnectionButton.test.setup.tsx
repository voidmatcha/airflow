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
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, vi } from "vitest";

import type { ConnectionResponse } from "openapi/requests/types.gen";

export const connectionMeta = ({
  accountType,
  regionDefault = null,
  withAccountField,
  withChoices,
  withIntegerArray,
  withRegionField,
}: {
  readonly accountType?: string;
  readonly regionDefault?: string | null;
  readonly withAccountField?: boolean;
  readonly withChoices?: boolean;
  readonly withIntegerArray?: boolean;
  readonly withRegionField?: boolean;
}) => ({
  formattedData: {
    empty: { extra_fields: {} },
    http: {
      connection_type: "http",
      default_conn_name: "http_default",
      extra_fields: withChoices
        ? {
            ids: {
              description: null,
              schema: { examples: [1, 2, { a: 1, b: 2 }], type: "array", values_display: { "1": "One" } },
              value: [],
            },
          }
        : withIntegerArray
          ? { ids: { description: null, schema: { items: { type: "integer" }, type: "array" }, value: [] } }
          : withAccountField
            ? {
                account_id: {
                  description: null,
                  schema: {
                    title: "Account ID",
                    type: accountType ? [accountType, "string"] : ["integer", "null"],
                  },
                  value: null,
                },
              }
            : withRegionField
              ? {
                  region: {
                    description: null,
                    schema: { title: "Region", type: ["string", "null"] },
                    value: regionDefault,
                  },
                }
              : {},
      hook_class_name: "airflow.providers.http.hooks.http.HttpHook",
      hook_name: "HTTP",
      standard_fields: { description: { hidden: false, placeholder: null, title: "Description" } },
    },
    other: {
      extra_fields: {
        region: { description: null, schema: { title: "Region", type: "string" }, value: "us" },
      },
    },
  },
  hookNames: { empty: "Empty", http: "HTTP", other: "Other" },
  isPending: false,
  keysList: ["http", "other", "empty"],
});

export const jsonEditorMock = {
  JsonEditor: ({
    onBlur,
    onChange,
    value,
  }: {
    readonly onBlur: () => void;
    readonly onChange: (value: string) => void;
    readonly value: string;
  }) => (
    <textarea
      aria-label="extra"
      onBlur={onBlur}
      onChange={(event) => onChange(event.target.value)}
      value={value}
    />
  ),
};

export const connection: ConnectionResponse = {
  conn_type: "http",
  connection_id: "billing",
  description: "old",
  extra: '{"account_id": 1234567890123456789}',
  host: null,
  login: null,
  password: null,
  port: null,
  schema: null,
  team_name: null,
};

export const mutate = vi.fn();
export const expectExtraUpdate = (extra: unknown, updateMask = ["extra"]) => {
  expect(mutate).toHaveBeenCalledWith(
    expect.objectContaining({
      requestBody: expect.objectContaining({ extra }) as unknown,
      updateMask,
    }),
  );
};

export const save = async () => {
  const button = screen.getByRole("button", { name: /save/iu });

  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(mutate).toHaveBeenCalledOnce());
};
export const openChoices = () => {
  const input = document.querySelector("#element_ids input[role=combobox]") as HTMLInputElement;

  fireEvent.keyDown(input, { key: "ArrowDown" });
};
