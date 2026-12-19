// Suppress native zoom without cancelling game taps, drags or multi-touch input.
document.addEventListener('gesturechange', e => e.preventDefault(), {capture:true, passive:false});
