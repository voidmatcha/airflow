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
import { useTranslation } from "react-i18next";

import { paramPlaceholder, useParamStore } from "src/queries/useParamStore";
import { formatJsonText, isIntegerArray } from "src/utils/formatJsonText";

import type { FlexibleFormElementProps } from ".";
import { JsonEditor } from "../JsonEditor";

export const FieldAdvancedArray = ({ name, namespace = "default", onUpdate }: FlexibleFormElementProps) => {
  const { t: translate } = useTranslation("components");
  const { disabled, fields, paramsDict, setParamsDict } = useParamStore(namespace);
  const param = paramsDict[name] ?? paramPlaceholder;
  // Determine the expected type based on schema
  const raw = fields?.get(name);
  const expectedType = param.schema.items?.type ?? (fields ? undefined : "object");

  const handleChange = (value: string) => {
    if (value === "") {
      if (paramsDict[name]) {
        // "undefined" values are removed from params, so we set it to null to avoid falling back to DAG defaults.
        paramsDict[name].value = null;
      }
      setParamsDict(paramsDict);
      onUpdate(value);
    } else {
      try {
        const parsedValue = JSON.parse(value) as unknown;

        if (!Array.isArray(parsedValue)) {
          onUpdate(undefined, translate("flexibleForm.validationErrorArrayNotArray"));

          return;
        }

        if (expectedType === "integer" && !isIntegerArray(value)) {
          onUpdate(
            undefined,
            translate("flexibleForm.validationErrorArrayElement", { type: "integer", values: value }),
          );

          return;
        }
        if (expectedType === "number" && !parsedValue.every((item) => typeof item === "number")) {
          onUpdate(undefined, translate("flexibleForm.validationErrorArrayNotNumbers"));

          return;
        } else if (
          expectedType === "object" &&
          !parsedValue.every((item) => typeof item === "object" && item !== null)
        ) {
          // Ensure all elements in the array are objects
          onUpdate(undefined, translate("flexibleForm.validationErrorArrayNotObject"));

          return;
        }

        if (paramsDict[name]) {
          paramsDict[name].value = parsedValue;
        }

        setParamsDict(paramsDict, fields ? { name, text: value } : undefined);
        // An explicit [] is present even though String([]) is empty.
        onUpdate(fields ? value : String(parsedValue));
      } catch (_error) {
        onUpdate(undefined, expectedType === "number" ? String(_error).replace("JSON", "Array") : _error);
      }
    }
  };

  return (
    <JsonEditor
      editable={!disabled}
      id={`element_${name}`}
      onChange={handleChange}
      value={raw && raw !== "null" ? formatJsonText(raw) : JSON.stringify(param.value ?? [], undefined, 2)}
    />
  );
};
