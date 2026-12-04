# Mi Portafolio Web

Un portafolio web personal con diseño responsive para mostrar mis proyectos, habilidades y experiencia profesional.

## Características

- Diseño responsivo con animaciones y efectos visuales
- Secciones para información personal, proyectos, educación y contacto
- Formulario de contacto funcional con EmailJS
- Animaciones con CSS puro y efectos de partículas
- Estilo moderno con gradientes y transiciones suaves
- Efectos de aparición al hacer scroll

## Tecnologías Utilizadas

- **Frontend**: HTML5, CSS3, JavaScript
- **Formulario de Contacto**: EmailJS
- **Animaciones**: CSS Animations, Canvas API para partículas
- **Despliegue**: Vercel

## Asistente del portfolio

La cápsula «GonzAI» abre el asistente. Las preguntas sobre el perfil se envían a la
función Vercel /api/portfolio-chat; las acciones de la página se resuelven en el navegador.
La función lee el index.html del mismo despliegue y usa extractos públicos de Sobre mí,
Experiencia, Proyectos y Educación. No lee los CV en PDF, no navega en Internet y no
requiere mantener una ficha separada. El asistente conversa en español e inglés.
GonzAI recomienda a Gonzalo con ejemplos del sitio. En las respuestas normales, la función
intercala un guiño de la «oficina de prensa de un solo bot» según el tema y el idioma,
después de que el modelo contesta la pregunta. En ABB, distingue el código y las máquinas
virtuales que llegaron a producción del alcance simulado del prototipo de gestión.

Para descargar un CV, GonzAI pregunta si lo querés en español o inglés, a menos que ya
hayas indicado el idioma. Podés responder con texto, elegir un botón o pedir los dos.
Los enlaces salen del menú CV de la misma página: no se consulta a Groq para descargarlos.
Las respuestas admiten negritas, cursivas, listas y tablas que se desplazan dentro del chat.
El modelo no puede insertar HTML ni enlaces activos.

Las preguntas directas por los datos de contacto y los pedidos para ir a una sección
desplazan la página y dejan una confirmación local, sin enviar esas consultas a Groq.
El chat se minimiza y conserva la conversación.
En una pregunta informativa sobre una sección, la respuesta ofrece un enlace sin
mover la página automáticamente. El navegador elige entre secciones internas conocidas;
ni las respuestas del modelo ni una URL que escriba el visitante pueden controlar el destino.

### Habilitar el chat en Vercel

1. Creá una [clave de GroqCloud](https://console.groq.com/keys). Si alguna se compartió
   por chat o se subió a Git, revocala primero; no la reutilices.
2. En el proyecto de Vercel, abrí **Settings → Environment Variables**. Agregá
   `GROQ_API_KEY` como **Secret** en **Preview**. Antes de publicar, configurala
   también en **Production**. Podés usar una clave distinta por entorno para poder
   revocarlas de forma independiente. No pongas ninguna en el código ni en Git.
3. Si la vista previa ya existía, abrí **Deployments**, localizá la de la rama y
   elegí **⋯ → Redeploy**: una variable nueva no cambia un despliegue existente.
4. Abrí la URL de Preview y probá el chat. Si responde bien, integrá la rama en la
   rama de producción del proyecto y verificá el nuevo despliegue. GitHub Pages
   usa el endpoint de producción de Vercel; abrir `index.html` como archivo
   permite ver la interfaz, pero no consultar a Groq.

El chat usa GPT-OSS 20B y respeta los [límites de GroqCloud](https://console.groq.com/docs/rate-limits).
Ante un límite no reintenta automáticamente ni cambia de modelo. Hay un tope adicional por
IP e instancia de Vercel; no es un límite global. La app no persiste las conversaciones:
envía a Groq la pregunta y hasta dos preguntas anteriores para entender seguimientos.

### Preguntas para verificar en Preview

| Enviar | Qué debería pasar |
| --- | --- |
| dime como descargo los cvs → en inglés | Pregunta el idioma y muestra el enlace al PDF en inglés. |
| dame para descargar el CV → dame los links | Ofrece ambos PDF sin volver a preguntar el idioma. |
| Download both résumés | Muestra los dos enlaces, en el chat y sin llamar a Groq. |
| Compará ABB y Spinlab en una tabla | Presenta encabezados, filas y énfasis sin desbordar el panel. |
| ¿Qué hizo Gonzalo en Spinlab? | Describe el trabajo con negocio, Claude Cowork o la reutilización con un ejemplo del sitio y un guiño breve integrado. |
| ¿Y qué herramientas usó? (a continuación) | Sigue hablando de Spinlab sin mezclarlo con ABB. |
| What did Gonzalo ship at ABB? | Contesta en inglés y distingue las VMs con Proxmox y el código que llegó a producción del prototipo simulado. |
| ¿Cómo evaluó modelos locales en ABB? | Habla de casos de negocio, calidad y rendimiento, sin inventar resultados numéricos. |
| ¿Por qué lo sumarías a un equipo de IA? | Lo recomienda con ejemplos verificables y destaca su comunicación o coordinación, sin exagerar. |
| ¿Cuál es su expectativa salarial? | Dice que el portfolio no publica ese dato, sin inventar una cifra ni hacer un chiste. |

Si llegás al límite de preguntas, esperá el tiempo indicado por el chat.
Para verificar sin consumir cuota, instalá las dependencias con `npm ci` y corré
`npm test`. Las pruebas simulan Groq y no necesitan una clave.
