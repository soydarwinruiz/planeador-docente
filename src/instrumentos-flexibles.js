// Motor y catálogo de instrumentos flexibles.
const FLEX_PRESETS=[
  {
    "nombre": "Rúbrica holística",
    "categoria": "Rúbricas",
    "campos": [
      {
        "nombre": "Desempeño global",
        "tipo": "opcion",
        "opciones": "Superior | 100\nAlto | 75\nBásico | 50\nBajo | 0",
        "peso": 1
      },
      {
        "nombre": "Retroalimentación",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Rúbrica de punto único",
    "categoria": "Rúbricas",
    "campos": [
      {
        "nombre": "Criterio y desempeño esperado",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Fortalezas",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Aspectos por mejorar",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Escala numérica",
    "categoria": "Escalas",
    "campos": [
      {
        "nombre": "Indicador",
        "tipo": "puntaje",
        "opciones": "",
        "peso": 1
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Escala descriptiva",
    "categoria": "Escalas",
    "campos": [
      {
        "nombre": "Indicador",
        "tipo": "opcion",
        "opciones": "Superior | 100\nAlto | 75\nBásico | 50\nBajo | 0",
        "peso": 1
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Escala gráfica",
    "categoria": "Escalas",
    "campos": [
      {
        "nombre": "Indicador",
        "tipo": "opcion",
        "opciones": "★★★★★ | 100\n★★★★ | 75\n★★★ | 50\n★★ | 25\n★ | 0",
        "peso": 1
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Escala Likert",
    "categoria": "Escalas",
    "campos": [
      {
        "nombre": "Afirmación",
        "tipo": "opcion",
        "opciones": "Totalmente de acuerdo | 100\nDe acuerdo | 75\nNeutral | 50\nEn desacuerdo | 25\nTotalmente en desacuerdo | 0",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Escala de frecuencia",
    "categoria": "Escalas",
    "campos": [
      {
        "nombre": "Conducta observada",
        "tipo": "opcion",
        "opciones": "Siempre | 100\nCasi siempre | 75\nA veces | 50\nNunca | 0",
        "peso": 1
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Escala de actitudes",
    "categoria": "Escalas",
    "campos": [
      {
        "nombre": "Actitud observable",
        "tipo": "opcion",
        "opciones": "Siempre | 100\nCasi siempre | 75\nA veces | 50\nNunca | 0",
        "peso": 0
      },
      {
        "nombre": "Contexto y evidencia",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Lista de cotejo ponderada",
    "categoria": "Listas",
    "campos": [
      {
        "nombre": "Indicador principal",
        "tipo": "opcion",
        "opciones": "Sí | 100\nNo | 0",
        "peso": 3
      },
      {
        "nombre": "Indicador secundario",
        "tipo": "opcion",
        "opciones": "Sí | 100\nNo | 0",
        "peso": 1
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Lista de cumplimiento parcial",
    "categoria": "Listas",
    "campos": [
      {
        "nombre": "Indicador",
        "tipo": "opcion",
        "opciones": "Cumple | 100\nParcialmente | 50\nNo cumple | 0",
        "peso": 1
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Guía de observación",
    "categoria": "Observación",
    "campos": [
      {
        "nombre": "Situación observada",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Indicador",
        "tipo": "opcion",
        "opciones": "Siempre | 100\nCasi siempre | 75\nA veces | 50\nNunca | 0",
        "peso": 0
      },
      {
        "nombre": "Evidencia",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Orientación pedagógica",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Registro anecdótico",
    "categoria": "Observación",
    "campos": [
      {
        "nombre": "Contexto",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Descripción objetiva del hecho",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Interpretación pedagógica",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Acción de seguimiento",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Diario de aprendizaje",
    "categoria": "Reflexión",
    "campos": [
      {
        "nombre": "¿Qué aprendí?",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "¿Qué dificultad encontré?",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "¿Qué haré para mejorar?",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Portafolio de evidencias",
    "categoria": "Evidencias",
    "campos": [
      {
        "nombre": "Producto o evidencia",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Ubicación o referencia del archivo",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Aprendizaje demostrado",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Reflexión y próxima meta",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Cuestionario o encuesta",
    "categoria": "Preguntas",
    "campos": [
      {
        "nombre": "Pregunta cerrada",
        "tipo": "opcion",
        "opciones": "Sí | 100\nNo | 0",
        "peso": 0
      },
      {
        "nombre": "Pregunta abierta",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Prueba objetiva (modelo)",
    "categoria": "Preguntas",
    "campos": [
      {
        "nombre": "Pregunta: configura la respuesta correcta",
        "tipo": "opcion",
        "opciones": "Opción correcta | 100\nDistractor 1 | 0\nDistractor 2 | 0",
        "peso": 1
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Prueba abierta o mixta",
    "categoria": "Preguntas",
    "campos": [
      {
        "nombre": "Pregunta abierta / respuesta",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Puntaje asignado por el docente",
        "tipo": "puntaje",
        "opciones": "",
        "peso": 1
      },
      {
        "nombre": "Pregunta cerrada",
        "tipo": "opcion",
        "opciones": "Opción correcta | 100\nDistractor | 0",
        "peso": 1
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Guía de entrevista",
    "categoria": "Preguntas",
    "campos": [
      {
        "nombre": "Pregunta",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Respuesta y evidencias",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Interpretación y seguimiento",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Ficha de seguimiento individual",
    "categoria": "Seguimiento",
    "campos": [
      {
        "nombre": "Meta",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Avance observado",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Dificultad",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Acuerdo y fecha de revisión",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Registro de participación",
    "categoria": "Seguimiento",
    "campos": [
      {
        "nombre": "Participación",
        "tipo": "opcion",
        "opciones": "Siempre | 100\nCasi siempre | 75\nA veces | 50\nNunca | 0",
        "peso": 0
      },
      {
        "nombre": "Aporte realizado",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Observaciones",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Matriz de competencias",
    "categoria": "Matrices",
    "campos": [
      {
        "nombre": "Competencia / evidencia",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Nivel de desarrollo",
        "tipo": "opcion",
        "opciones": "Superior | 100\nAlto | 75\nBásico | 50\nBajo | 0",
        "peso": 1
      },
      {
        "nombre": "Acción de mejora",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Matriz de indicadores",
    "categoria": "Matrices",
    "campos": [
      {
        "nombre": "Indicador",
        "tipo": "opcion",
        "opciones": "Superior | 100\nAlto | 75\nBásico | 50\nBajo | 0",
        "peso": 1
      },
      {
        "nombre": "Evidencia",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Ficha de retroalimentación",
    "categoria": "Seguimiento",
    "campos": [
      {
        "nombre": "Fortalezas",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Aspectos a mejorar",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Siguiente paso",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Contrato de aprendizaje",
    "categoria": "Seguimiento",
    "campos": [
      {
        "nombre": "Meta acordada",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Compromisos del estudiante",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Apoyos del docente",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Fecha de revisión",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Cumplimiento",
        "tipo": "opcion",
        "opciones": "Siempre | 100\nCasi siempre | 75\nA veces | 50\nNunca | 0",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  },
  {
    "nombre": "Instrumento híbrido personalizado",
    "categoria": "Personalizado",
    "campos": [
      {
        "nombre": "Criterio",
        "tipo": "opcion",
        "opciones": "Superior | 100\nAlto | 75\nBásico | 50\nBajo | 0",
        "peso": 1
      },
      {
        "nombre": "Evidencias y observaciones",
        "tipo": "texto",
        "opciones": "",
        "peso": 0
      },
      {
        "nombre": "Puntaje manual",
        "tipo": "puntaje",
        "opciones": "",
        "peso": 0
      }
    ],
    "descripcion": "Adapta los campos a tu objetivo. Peso 0 = no interviene en la nota."
  }
];
function flexOpciones(c){return String(c.opciones||'').split(/\r?\n/).filter(x=>x.trim()).map(x=>{const i=x.lastIndexOf('|');return {nombre:(i<0?x:x.slice(0,i)).trim(),valor:i<0?NaN:Number(x.slice(i+1).trim()||NaN)};});}

function flexValidar(t){if(!String(t.nombre||'').trim()||!Array.isArray(t.campos)||!t.campos.length||t.campos.length>100)return 'Indica un nombre y entre 1 y 100 campos.';for(const c of t.campos){if(!String(c.nombre||'').trim()||!['texto','opcion','puntaje'].includes(c.tipo)||!Number.isFinite(c.peso)||c.peso<0||c.peso>1000)return 'Revisa nombres, tipos y pesos (0 a 1000).';if(c.tipo==='texto'&&c.peso!==0)return 'Los campos de texto no tienen peso. Añade un puntaje manual si necesitas calificarlos.';if(c.tipo==='opcion'){const o=flexOpciones(c);if(o.length<2||o.length>30||o.some(x=>!x.nombre||!Number.isFinite(x.valor)||x.valor<0||x.valor>100)||new Set(o.map(x=>x.nombre)).size!==o.length)return 'Cada opción debe tener un nombre único y un valor entre 0 y 100 (Nombre | valor).';}}return '';}

// Solo la plantilla holística original vincula sus cuatro niveles a los rangos
// institucionales. Las opciones y los pesos personalizados conservan su fórmula.
function flexNivelElegido(t,res) {
  const activos = t.campos.filter(c=>c.peso>0);
  if (activos.length !== 1 || activos[0].tipo !== 'opcion') return null;
  const indice = res[t.campos.indexOf(activos[0])];
  if (indice == null || indice === '') return null;
  return flexOpciones(activos[0])[Number(indice)]?.nombre || null;
}
function flexNota(t,res,min,max) {
  if (flexValidar(t) || !Number.isFinite(min) || !Number.isFinite(max) || max<=min) return null;
  let suma=0,pesos=0;
  for (let i=0;i<t.campos.length;i++) {
    const c=t.campos[i];
    if (c.peso===0) continue;
    const r=res[i];
    if (r==null || String(r).trim()==='') return null;
    const n=c.tipo==='opcion'?flexOpciones(c)[Number(r)]?.valor:Number(r);
    if (!Number.isFinite(n) || n<0 || n>100) return null;
    suma+=n*c.peso; pesos+=c.peso;
  }
  if (!pesos) return null;
  const valor = min+(max-min)*suma/(100*pesos);
  const c = t.campos[0], plantilla = FLEX_PRESETS[0].campos[0];
  if (typeof S === 'undefined' || !S || min !== +S.config.escalaMin || max !== +S.config.escalaMax ||
      c.peso<=0 || c.nombre!==plantilla.nombre || c.opciones!==plantilla.opciones) return valor;
  const elegido = flexNivelElegido(t,res);
  const nivel = (S.config.desempenos || []).find(d=>d.nombre===elegido);
  if (!nivel || desempeno(valor)===elegido || !(+nivel.desde>=min && +nivel.hasta<=max && +nivel.desde<=+nivel.hasta)) return valor;
  return Math.max(+nivel.desde,Math.min(+nivel.hasta,valor));
}
