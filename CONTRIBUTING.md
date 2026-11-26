# Contributing to AssetFlow CLI

First off, thank you for checking out AssetFlow! We welcome contributions of all sizes.

## Development Setup

1. **Clone the repository**
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Build TypeScript source**:
   ```bash
   npm run build
   # Or start compiler watch mode
   npm run dev
   ```
4. **Run tests**:
   ```bash
   npm run test
   ```

## Licensing of Contributions

AssetFlow is MIT licensed, and contributions come in on the same terms
("inbound = outbound"). There is no CLA to sign and no copyright assignment.

By opening a pull request you confirm that:

- you wrote the code, or it is compatible with the MIT license;
- you are happy for it to be distributed under the [MIT License](LICENSE).

Keep the existing SPDX header (`SPDX-License-Identifier: MIT`) at the top of any
new source file.

## Guidelines

- **Strict Typing**: Strict TypeScript mode is enabled. Do not use `any` types.
- **Testing**: Ensure that unit tests are added or updated to cover your new features.
- **Visual Integrity**: Verify that optimized outputs do not contain visual degradation.
- **Commit Messages**: Follow clean semantic formatting (e.g. `feat: add SVG support`, `fix: ignore dotfiles in watch`).