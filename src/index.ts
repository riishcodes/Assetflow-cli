#!/usr/bin/env node
/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: MIT
 *
 * https://flow.riish.in
 */
import { runCli } from './cli.js';

const projectRoot = process.cwd();

runCli(process.argv, projectRoot);
