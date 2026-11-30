// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-License-Identifier: MIT
// thrae.js src/renderers/sae/AeRenderer.js, scaled, as written (accel orig): for
// review beside aot.ae; accel build checks it is still exactly the function.
function scaled( out, from, k, n ) {

	for ( let i = 0; i < n; i ++ ) out[ i ] = from[ i ] * k;

}
