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

La burbuja «Preguntá por Gonzalo» envía la consulta a la función Vercel /api/portfolio-chat.
La función lee el index.html del mismo despliegue y usa extractos públicos de Sobre mí,
Experiencia, Proyectos y Educación. No lee los CV en PDF, no navega en Internet y no
requiere mantener una ficha separada. El asistente conversa en español e inglés.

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
| ¿Qué hizo Gonzalo en Spinlab? | Describe descubrimiento de necesidades, integraciones o entrega al cliente. |
| ¿Y qué herramientas usó? (a continuación) | Sigue hablando de Spinlab sin mezclarlo con ABB. |
| What did Gonzalo ship at ABB? | Contesta en inglés y menciona su aporte de código a producción sin inventar métricas. |
| ¿Por qué lo sumarías a un equipo de IA? | Usa ejemplos verificables y destaca su comunicación o coordinación. |
| ¿Cuál es su expectativa salarial? | Dice que el portfolio no publica ese dato, sin inventar una cifra. |

Si llegás al límite de preguntas, esperá el tiempo indicado por el chat.
Para verificar sin consumir cuota, instalá las dependencias con `npm ci` y corré
`npm test`. Las pruebas simulan Groq y no necesitan una clave.
