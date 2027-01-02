// Draws the archer: bent paintings from one sheet, and the light, shadows and dust around them.
const MESH = [
  `attribute vec2 place;attribute vec2 sheet;attribute float shade;
uniform vec4 view;varying vec2 spot;varying vec2 at;varying float dark;
void main(){spot=sheet;at=place;dark=shade;gl_Position=vec4(place*view.xy+view.zw,0.,1.);}`,
  `precision mediump float;varying vec2 spot;varying highp vec2 at;varying float dark;
uniform sampler2D paint;uniform highp vec3 lamp;uniform highp vec4 fire;uniform vec4 glow;
void main(){vec4 c=texture2D(paint,spot,-.5);
highp vec2 d=(at-lamp.xy)/lamp.z;float l=max(0.,1.-dot(d,d));l*=l;
highp vec2 e=(at-fire.xy)/fire.z;float f=max(0.,1.-dot(e,e));
vec3 light=glow.rgb*l*glow.a+vec3(1.,.42,.14)*f*fire.w;
c.rgb*=dark>0.?vec3(dark)+light*dark:light*-dark;
gl_FragColor=dark>0.?min(c,vec4(c.a)):vec4(c.rgb,0.);}`
]
const GLOW = [
  `attribute vec2 place;attribute vec2 edge;attribute vec4 color;
uniform vec4 view;varying vec2 from;varying vec4 tint;
void main(){from=edge;tint=color;gl_Position=vec4(place*view.xy+view.zw,0.,1.);}`,
  `precision mediump float;varying vec2 from;varying vec4 tint;
void main(){float f=max(0.,1.-dot(from,from));gl_FragColor=tint*f*f;}`
]

function program(gl, [vertex, fragment], names) {
  const made = gl.createProgram()
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment]
  ]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(made, shader)
  }
  names.forEach((name, index) => gl.bindAttribLocation(made, index, name))
  gl.linkProgram(made)
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(made) || 'No WebGL')
  }
  return { made, at: (name) => gl.getUniformLocation(made, name) }
}

export function openStage(canvas, sheet, road) {
  const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true })
  if (!gl) {
    throw new Error('No WebGL')
  }
  const mesh = program(gl, MESH, ['place', 'sheet', 'shade'])
  const glow = program(gl, GLOW, ['place', 'edge', 'color'])
  const mine = Object.fromEntries(
    ['view', 'lamp', 'fire', 'glow'].map((name) => [name, mesh.at(name)])
  )
  const glowView = glow.at('view')
  const [meshes, glows] = [gl.createBuffer(), gl.createBuffer()]
  const paint = (image, small) => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    if (small) {
      gl.generateMipmap(gl.TEXTURE_2D)
    }
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return texture
  }
  const archer = paint(sheet, true)
  const stones = paint(road, false)
  for (const index of [0, 1, 2]) {
    gl.enableVertexAttribArray(index)
  }
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  let view = [1, 1, 0, 0]
  const orders = []

  function pickMesh(data, { lamp, fire, glow: color }) {
    gl.useProgram(mesh.made)
    gl.uniform4f(mine.view, ...view)
    gl.uniform3f(mine.lamp, ...lamp)
    gl.uniform4f(mine.fire, ...fire)
    gl.uniform4f(mine.glow, ...color)
    gl.bindBuffer(gl.ARRAY_BUFFER, meshes)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0)
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 8)
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, 16)
  }

  return {
    // The canvas shows `wide` x `high` units around `left`, `top`, with `dots` device pixels per unit.
    size(wide, high, dots) {
      canvas.width = Math.ceil(wide * dots)
      canvas.height = Math.ceil(high * dots)
      gl.viewport(0, 0, canvas.width, canvas.height)
    },
    look(left, top, dots) {
      const [x, y] = [(2 * dots) / canvas.width, (-2 * dots) / canvas.height]
      view = [x, y, -left * x - 1, -top * y + 1]
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
    // The triangles of the archer, in each of the orders they can be painted in.
    order(lists) {
      for (const indices of lists) {
        const buffer = gl.createBuffer()
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
        orders.push({ buffer, many: indices.length })
      }
    },
    // Only what the lights add to the stones, from the painting of the road itself.
    road(data, lights) {
      gl.bindTexture(gl.TEXTURE_2D, stones)
      pickMesh(data, lights)
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 5)
    },
    archer(data, which, lights) {
      gl.bindTexture(gl.TEXTURE_2D, archer)
      pickMesh(data, lights)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, orders[which].buffer)
      gl.drawElements(gl.TRIANGLES, orders[which].many, gl.UNSIGNED_SHORT, 0)
    },
    // Soft spots: x, y, half width, half height and color, where no alpha means light.
    glows(list) {
      if (!list.length) {
        return
      }
      const data = new Float32Array(list.length * 48)
      let next = 0
      for (const [x, y, wide, high, ...color] of list) {
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [-1, 1],
          [1, -1],
          [1, 1]
        ]) {
          data.set([x + a * wide, y + b * high, a, b, ...color], next)
          next += 8
        }
      }
      gl.useProgram(glow.made)
      gl.uniform4f(glowView, ...view)
      gl.bindBuffer(gl.ARRAY_BUFFER, glows)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 32, 0)
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 8)
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16)
      gl.drawArrays(gl.TRIANGLES, 0, list.length * 6)
    },
    close() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
