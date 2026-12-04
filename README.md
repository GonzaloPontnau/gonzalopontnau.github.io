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

GonzAI usa el contenido textual público del index.html del mismo despliegue: perfil, experiencia,
proyectos, formación, certificaciones y contacto. No lee el contenido de los PDF ni navega por sitios
externos. No hay una ficha paralela ni una lista de frases que reconocer.

GPT-OSS recibe siempre el índice completo de temas, los enlaces públicos y detalle relevante.
Interpreta la intención y devuelve una respuesta y los IDs de las acciones pertinentes.
Si necesita más evidencia, puede consultar hasta dos fichas completas en una lectura adicional.
El servidor y el navegador verifican los IDs
contra el HTML: las URLs, los archivos y el correo salen de los enlaces ya publicados.
El chat puede ofrecer LinkedIn, GitHub, ambos CV (o uno si se especifica idioma), demos,
repositorios y certificados; también puede desplazar la página a una sección o tarjeta concreta.
En pantallas chicas, el panel se minimiza al navegar y conserva la conversación. Los enlaces
externos y las descargas requieren un clic; el asistente no puede enviar formularios.
Ante una caída del servicio, el chat ofrece enlaces básicos sin aparentar haber contestado.

Para incorporar otra sección o tarjeta, dale un ID y marcala con data-gonzai-section y sus
etiquetas data-gonzai-label / data-gonzai-label-en. Marcá un solo enlace canónico por destino
con data-gonzai-link y las mismas etiquetas. El contenido y las URLs se actualizan con el HTML.
Las respuestas conservan el formato Markdown sencillo y el guiño de GonzAI cuando corresponde.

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
para interpretar seguimientos, envía a Groq la pregunta y hasta dos turnos recientes con un
fragmento de la respuesta y los IDs de las acciones ofrecidas. Los errores no registran el contenido.

### Preguntas para verificar en Preview

| Enviar | Qué debería pasar |
| --- | --- |
| Cual es el perfil de linkedin | Entrega el enlace directo a LinkedIn, sin desplazar la página. |
| ¿Dónde puedo encontrar el perfil completo de Gonzalo? → Solo la versión en inglés | Ofrece LinkedIn y los CV; en el seguimiento, deja solo el PDF en inglés. |
| Quiero probar la app que responde a licitaciones | Entrega la demo de TenderCortex. |
| ¿Por dónde le puedo escribir? | Entrega el correo público y desplaza la página a Contacto. |
| Compará ABB y Spinlab en una tabla | Presenta encabezados, filas y énfasis sin desbordar el panel. |
| ¿Qué hizo Gonzalo en Spinlab? | Responde con hechos del sitio y lleva a la ficha de Spinlab. |
| ¿Y qué herramientas usó? (a continuación) | Sigue hablando de Spinlab sin mezclarlo con ABB. |
| What did Gonzalo ship at ABB? | Contesta en inglés y distingue las VMs con Proxmox y el código que llegó a producción del prototipo simulado. |
| ¿Cómo evaluó modelos locales en ABB? | Habla de casos de negocio, calidad y rendimiento, sin inventar resultados numéricos. |
| ¿Por qué lo sumarías a un equipo de IA? | Lo recomienda con ejemplos verificables y destaca su comunicación o coordinación, sin exagerar. |
| ¿Cuál es su expectativa salarial? | Dice que el portfolio no publica ese dato, sin inventar una cifra ni hacer un chiste. |

Si llegás al límite de preguntas, esperá el tiempo indicado por el chat.
Para verificar sin consumir cuota, instalá las dependencias con `npm ci` y corré
`npm test`. Las pruebas simulan Groq y no necesitan una clave.
