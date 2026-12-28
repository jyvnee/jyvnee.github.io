---
title: "Java 코드가 실행되기까지: JDK, JRE, JVM과 바이트코드"
date: 2026-12-28 11:52:21 +0900
permalink: /posts/Java-코드가-실행되기까지-JDK-JRE-JVM과-바이트코드/
tags: [Java, JVM, JDK, JRE, 바이트코드, javac]
inkling_id: 01MAX8HVKA89BCM36H6SNDVPTQ
categories: [Java, JVM]
description: javac가 소스를 바이트코드로 컴파일하고 JVM이 클래스를 로딩해 실행하는 과정을 javap 출력과 함께 따라가고, JDK, JRE, JVM의 관계와 Java 11 이후 JRE 배포 변화를 정리한다.
---

터미널에 `javac Hello.java`와 `java Hello`를 차례로 입력하면 화면에 실행 결과가 출력된다. 명령은 두 줄뿐이지만 그 사이에 소스 코드는 바이트코드라는 중간 형태로 바뀌고, JVM이 그 바이트코드를 읽어 실제 기계에서 실행한다. 예제 출력은 OpenJDK 21에서 확인했다.

## Java 코드의 컴파일과 실행

C 프로그램은 일반적으로 실행 전에 대상 운영체제와 CPU 아키텍처에 맞게 컴파일하고 링크한다. Linux x86-64용으로 빌드한 실행 파일을 Windows나 ARM 기반 macOS에서 네이티브 실행하려면 대상 플랫폼에 맞게 다시 빌드해야 한다.

Java는 소스 코드의 컴파일과 바이트코드의 실행을 분리한다. 먼저 `javac` 컴파일러가 소스 코드를 바이트코드로 바꾼다. 바이트코드는 JVM(Java Virtual Machine)이라는 가상 머신이 이해하는 명령어 집합이고, 특정 CPU에 묶여 있지 않다. 그다음 각 플랫폼에 설치된 JVM이 바이트코드를 읽어 실제 기계에서 실행한다.

![javac로 한 번 컴파일한 Hello.class를 Linux, Windows, macOS용 JVM이 각자 x86-64나 ARM64 기계어로 실행하는 흐름](</assets/inkling/4d091a98fdbf18317c0260d3847ca9d8.png>)

)

javac로 한 번 컴파일한 Hello.class를 Linux, Windows, macOS용 JVM이 각자 x86-64나 ARM64 기계어로 실행하는 흐름

호환되는 JVM과 필요한 라이브러리가 있다면 같은 `.class` 파일을 서로 다른 운영체제와 CPU 환경에서 실행할 수 있다. 네이티브 라이브러리나 운영체제에 종속적인 기능을 사용하는 프로그램은 플랫폼에 맞게 실행 환경을 구성해야 한다. JVM 자체는 운영체제와 CPU에 맞게 구현되므로 JDK(Java Development Kit)를 내려받을 때도 운영체제와 CPU 아키텍처를 선택해야 한다.

## 1단계: javac가 바이트코드를 만든다

다음 코드를 `Hello.java`로 저장한다.

```java
public class Hello {
    public static void main(String[] args) {
        int a = 10;
        int b = 20;
        System.out.println("sum = " + (a + b));
    }
}
```

`javac`로 컴파일하면 같은 디렉터리에 `Hello.class`가 생긴다.

```bash
javac Hello.java
ls
```

```
Hello.class
Hello.java
```

`javac`는 기본적으로 소스 파일과 같은 위치에 class 파일을 쓴다. 프로젝트가 커지면 소스와 결과물이 섞이므로 `-d` 옵션으로 출력 디렉터리를 따로 지정하는 편이 좋다([javac 명령 문서](https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html)).

### javap로 바이트코드 읽기

`.class` 파일은 바이트코드뿐 아니라 상수 풀, 필드와 메서드 정보 등을 담은 바이너리 형식이다. JDK에 들어 있는 `javap`에 `-c` 옵션을 주면 바이트코드 명령을 사람이 읽을 수 있는 형태로 역어셈블해 보여 준다.

```bash
javap -c Hello.class
```

```
Compiled from "Hello.java"
public class Hello {
  public Hello();
    Code:
       0: aload_0
       1: invokespecial #1                  // Method java/lang/Object."<init>":()V
       4: return

  public static void main(java.lang.String[]);
    Code:
       0: bipush        10
       2: istore_1
       3: bipush        20
       5: istore_2
       6: getstatic     #7                  // Field java/lang/System.out:Ljava/io/PrintStream;
       9: iload_1
      10: iload_2
      11: iadd
      12: invokedynamic #13,  0             // InvokeDynamic #0:makeConcatWithConstants:(I)Ljava/lang/String;
      17: invokevirtual #17                 // Method java/io/PrintStream.println:(Ljava/lang/String;)V
      20: return
}
```

명령어 앞의 숫자는 소스 코드의 줄 번호가 아니라 메서드 바이트코드의 시작점을 기준으로 한 바이트 오프셋이다.

소스에 쓰지 않은 생성자 `Hello()`가 들어 있다. 클래스에 생성자를 선언하지 않으면 컴파일러가 기본 생성자를 만들어 넣고, 이 생성자는 부모 클래스인 `Object`의 생성자(`<init>`)를 호출한다.

`main` 메서드의 명령을 보면 JVM이 값을 다루는 방식을 알 수 있다. x86 같은 실제 CPU의 명령어는 `add eax, ebx`처럼 레지스터라는 저장 칸의 이름을 직접 지정해 계산한다. JVM 바이트코드에는 이런 칸 이름이 없다. 대신 피연산자 스택이라는 공간에 값을 쌓고, 명령어는 스택 맨 위에서 값을 꺼내 계산한 뒤 결과를 다시 올린다. 이런 스택 기반 구조 덕분에 바이트코드는 특정 CPU의 레지스터 구성을 가정하지 않는다. 실제로 실행할 때는 JIT 컴파일러가 스택 연산을 그 CPU의 레지스터를 쓰는 기계어로 바꿀 수 있다. 아래 그림은 `main`의 명령을 하나씩 실행할 때마다 지역 변수 슬롯과 피연산자 스택이 어떻게 바뀌는지 보여 준다. 주황색은 그 명령으로 바뀐 값이다.

![bipush 10, istore_1, bipush 20, istore_2, getstatic, iload_1, iload_2, iadd를 차례로 실행할 때 지역 변수 슬롯 0~2와 피연산자 스택의 상태 변화. 마지막에는 스택에 System.out과 30이 남는다](</assets/inkling/f1e8e679fe38954e77d3a7065e4884e9.png>)

bipush 10, istore_1, bipush 20, istore_2, getstatic, iload_1, iload_2, iadd를 차례로 실행할 때 지역 변수 슬롯 0~2와 피연산자 스택의 상태 변화. 마지막에는 스택에 System.out과 30이 남는다

- `bipush 10`은 정수 10을 스택에 올리고, `istore_1`은 스택 맨 위 값을 꺼내 1번 지역 변수 슬롯(`a`)에 저장한다. 0번 슬롯에는 `args` 배열의 참조가 들어 있다.
- `iload_1`, `iload_2`가 `a`와 `b`를 다시 스택에 올리면 `iadd`가 두 값을 꺼내 더한 결과를 스택에 올린다.
- `getstatic`은 `System.out` 필드의 참조 값을 스택에 올린다. `iadd` 실행 후 `invokedynamic`은 정수 30을 꺼내 문자열 `"sum = 30"`의 참조를 스택에 올린다. `invokevirtual`은 문자열과 PrintStream 참조를 꺼내 `println`을 호출한다.

`a`와 `b`는 상수 변수(상수 표현식으로 초기화한 `final` 기본형이나 `String` 변수)가 아니므로 `a + b`는 Java 언어 명세상 상수 표현식이 아니다. 이 예제에서 `javac`는 덧셈을 `iadd` 명령으로 남겼다. 문자열 결합은 `StringBuilder` 호출 대신 `invokedynamic` 명령 하나로 컴파일되어 있다. JDK 9부터 `javac`는 Java 9 이상을 대상으로 컴파일할 때 상수 표현식이 아닌 문자열 결합에 기본적으로 이 방식을 사용하고, 실제 결합 방법은 실행 시점에 표준 라이브러리의 `StringConcatFactory`가 정한다. 단, `--release 8`처럼 Java 8 이하를 대상으로 컴파일하면 예전처럼 `StringBuilder` 호출로 만든다. 같은 소스라도 어느 버전의 `javac`로 컴파일하느냐에 따라 바이트코드가 달라질 수 있다.

### class 파일의 앞부분: 매직 넘버와 버전

class 파일의 첫 8바이트를 16진수로 출력해 보면 모든 class 파일에 공통된 머리말이 보인다.

```bash
od -A d -t x1 -N 8 Hello.class
```

```
0000000 ca fe ba be 00 00 00 41
```

처음 4바이트 `CA FE BA BE`는 class 파일임을 표시하는 매직 넘버다. 이어지는 2바이트는 마이너 버전(0), 그다음 2바이트는 메이저 버전이다. 16진수 `0x41`은 10진수로 65이고, [JVM 명세 4장](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-4.html)의 버전 표에서 Java SE 21에 해당한다. Java SE 8은 52다.

메이저 버전이 중요한 이유는 JVM이 자기가 지원하는 범위의 class 파일만 실행하기 때문이다. Java SE N을 따르는 JVM은 명세가 정한 범위의 메이저 버전을 지원해야 하고, 범위를 벗어난 class 파일을 읽으면 [`UnsupportedClassVersionError`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/UnsupportedClassVersionError.html)를 던진다. JDK 21의 기본 설정으로 컴파일한 클래스를 Java 17 JVM에서 실행하면 이 오류가 난다.

오래된 JVM에서도 실행되는 class 파일이 필요하면 `--release` 옵션으로 대상 버전을 지정한다. 이 옵션은 해당 버전의 언어 규칙과 API 기준으로 컴파일하고, 그 버전에 맞는 class 파일을 만든다.

```bash
javac --release 8 -d out8 Hello.java
javap -v out8/Hello.class | grep major
```

```
warning: [options] source value 8 is obsolete and will be removed in a future release
warning: [options] target value 8 is obsolete and will be removed in a future release
warning: [options] To suppress warnings about obsolete options, use -Xlint:-options.
3 warnings
  major version: 52
```

`out8/Hello.class`의 메이저 버전은 52다. 출력 디렉터리를 분리했으므로 기존 Java 21용 `Hello.class`는 그대로 남는다. JDK 21에서는 Java 8 대상 컴파일 옵션이 향후 릴리스에서 제거된다는 경고가 함께 나온다. `--release`에 쓸 수 있는 값은 현재 버전과 일부 이전 버전으로 제한된다.

## 2단계: JVM이 바이트코드를 실행한다

컴파일한 클래스는 `java` 명령으로 실행한다. 이때 인자로 파일 이름이 아닌 클래스 이름을 넘긴다.

```bash
java Hello
```

```
sum = 30
```

`java` 명령은 JVM을 띄우고, JVM은 클래스 경로에서 `Hello` 클래스를 찾아 `main` 메서드부터 실행한다. JVM의 실행 과정은 클래스 로딩, 런타임 데이터 영역, 실행 엔진을 중심으로 설명할 수 있다.

![Hello.class가 JVM 안의 클래스 로더, 런타임 데이터 영역, 실행 엔진을 거쳐 운영체제와 CPU에서 실행되는 단계](</assets/inkling/843a9a09b1fbc2e40b18ebc46981434b.png>)

Hello.class가 JVM 안의 클래스 로더, 런타임 데이터 영역, 실행 엔진을 거쳐 운영체제와 CPU에서 실행되는 단계

클래스 로더는 클래스의 바이너리 표현을 찾아 로딩한다. JVM의 링킹은 바이트코드가 명세를 지키는지 확인하는 검증, 정적 필드를 만들고 기본값으로 초기화하는 준비, 기호 참조를 실제 참조로 바꾸는 해석으로 구성된다. 검증과 준비는 초기화 전에 완료되지만, 해석은 해당 참조가 필요한 시점까지 미뤄질 수 있다. JVM은 초기화가 필요한 시점에 클래스의 정적 초기화 코드를 실행한다. 그림에서는 로딩, 링킹, 초기화를 클래스 로더 칸 하나로 묶었다. JVM은 로딩한 클래스 정보와 객체, 메서드 호출 정보를 런타임 데이터 영역에 나눠 저장한다. 실행 엔진은 바이트코드 명령을 실제 기계에서 수행한다. 각 단계의 세부 동작은 이 시리즈의 다음 편들에서 하나씩 다룬다.

### 클래스 로딩 로그 확인하기

`-Xlog:class+load` 옵션을 주면 JVM이 어떤 클래스를 어디서 로딩하는지 로그로 볼 수 있다.

```bash
java -Xlog:class+load -cp . Hello
```

출력 중 일부를 추리면 다음과 같다.

```
[0.013s][info][class,load] java.lang.Object source: shared objects file
[0.013s][info][class,load] java.lang.String source: shared objects file
...
[0.034s][info][class,load] Hello source: file:/tmp/example/
```

이 환경에서는 로그가 540줄 넘게 나왔다. 로딩되는 클래스 수와 로그는 JDK 버전 및 실행 환경에 따라 달라진다. 한 줄을 출력하는 프로그램이라도 JVM은 `Object`, `String`, `System`처럼 실행에 필요한 표준 라이브러리 클래스를 수백 개 로딩한다. 직접 작성한 `Hello`는 표준 클래스와 달리 클래스 경로의 디렉터리에서 로딩된다. 표준 클래스 옆의 `shared objects file`은 CDS(Class Data Sharing) 아카이브를 뜻한다. JDK가 자주 쓰는 표준 클래스를 미리 처리해 파일로 만들어 두고, JVM은 시작할 때 이 파일을 메모리에 바로 매핑해 시작 시간을 줄인다.

### 인터프리터와 JIT 컴파일러

`java -version`을 실행하면 출력 마지막에 다음과 같은 줄이 나온다.

```
OpenJDK 64-Bit Server VM (build 21.0.13.1+2-1-24.04.1-Ubuntu, mixed mode, sharing)
```

`mixed mode`는 실행 엔진이 인터프리터와 JIT(Just-In-Time) 컴파일러를 함께 쓴다는 뜻이고, `sharing`은 앞에서 본 CDS가 켜져 있다는 뜻이다. OpenJDK의 기본 JVM인 HotSpot은 일반적으로 인터프리터에서 바이트코드 명령을 실행하면서 실행 정보를 수집한다. 자주 실행되는 메서드나 반복문은 JIT 컴파일의 대상이 된다([HotSpot 개요](https://docs.oracle.com/en/java/javase/21/vm/java-virtual-machine-technology-overview.html)). HotSpot은 이런 코드를 기계어로 컴파일하고 최적화해 반복적인 해석 비용을 줄인다. 최적화할 때 세운 전제가 실행 중에 깨지면 그 코드는 인터프리터 실행으로 돌아갈 수도 있다.

### JVM은 Java 언어를 모른다

[JVM 명세 1장](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-1.html)은 JVM이 Java 프로그래밍 언어에 대해서는 알지 못하고 class 파일이라는 바이너리 형식만 안다고 설명한다. 올바른 class 파일만 만들 수 있으면 어떤 언어든 JVM 위에서 실행할 수 있다. Kotlin, Scala, Groovy가 각자의 컴파일러로 class 파일을 만들어 JVM에서 실행되고, Java 라이브러리를 그대로 호출할 수 있는 것도 이 덕분이다. 대신 JVM은 class 파일을 실행하기 전에 구조와 명령이 명세를 지키는지 엄격하게 검사한다.

## JDK, JRE, JVM의 관계

JDK, JRE(Java Runtime Environment), JVM은 개발과 실행에 필요한 구성 요소를 구분하는 개념이다.

![JDK 안에 JRE가, JRE 안에 JVM이 들어 있는 포함 관계. JVM은 클래스 로더, 런타임 데이터 영역, 실행 엔진, 가비지 컬렉터를, JRE는 표준 클래스 라이브러리를, JDK는 javac 같은 개발 도구를 더한다](</assets/inkling/cca125ee94ea10a808226a27e41f916e.png>)

JDK 안에 JRE가, JRE 안에 JVM이 들어 있는 포함 관계. JVM은 클래스 로더, 런타임 데이터 영역, 실행 엔진, 가비지 컬렉터를, JRE는 표준 클래스 라이브러리를, JDK는 javac 같은 개발 도구를 더한다

이 그림은 기능을 기준으로 한 개념적 포함 관계다. Java 9에서 모듈형 런타임 이미지가 도입되면서 JDK 내부의 별도 `jre` 디렉터리가 사라졌다([JEP 220](https://openjdk.org/jeps/220)).

| 구분 | 들어 있는 것 | 필요한 상황 |
| --- | --- | --- |
| JVM | 클래스 로더, 런타임 데이터 영역, 실행 엔진, 가비지 컬렉터 | 바이트코드를 실제로 실행할 때 |
| JRE | JVM, 표준 클래스 라이브러리, 실행 지원 구성 요소 | 이미 컴파일된 Java 프로그램을 실행만 할 때 |
| JDK | JRE와 개발 도구 | 코드를 컴파일하고, 디버깅하고, 배포용으로 묶을 때 |

JVM만으로는 앞의 예제를 실행할 수 없다. `System.out.println`이 동작하려면 `System`, `PrintStream`, `String` 같은 클래스가 있어야 하는데, 이 클래스들은 JVM이 아닌 표준 클래스 라이브러리에 들어 있다. JRE는 JVM과 표준 라이브러리, 실행에 필요한 네이티브 라이브러리 및 지원 파일을 포함하는 실행 환경이다.

JDK는 여기에 개발 도구를 더한 묶음이다. 이 글에서 쓴 `javac`와 `javap`가 모두 JDK의 도구이고, OpenJDK 21의 `bin` 디렉터리에는 이 밖에도 `jar`, `jlink`, `jshell`, `jdb`, `jcmd`, `jstack` 같은 도구가 들어 있다. 개발자는 JDK 하나만 설치하면 컴파일과 실행을 모두 할 수 있다.

### Java 11 이후 JRE 배포 방식의 변화

JDK 10까지는 Oracle이 JDK와 별도로 JRE 설치 파일을 배포했고, 프로그램을 실행하기만 하는 사용자는 JRE만 설치했다. 이 방식은 JDK 11에서 바뀌었다. Oracle은 JDK 11부터 JDK와 내용이 다른 JRE 이미지를 따로 배포하지 않기로 했고, OpenJDK 빌드에서도 별도 JRE 이미지를 없앴다([JDK-8200132](https://bugs.openjdk.org/browse/JDK-8200132)).

그 대신 Java 9에서 도입된 모듈 시스템과 `jlink` 도구로 애플리케이션에 필요한 모듈만 골라 런타임을 직접 만들 수 있다. 예제 `Hello`가 어떤 모듈을 쓰는지 `jdeps`로 확인한 뒤, 그 모듈만 담은 런타임을 만들어 보면 다음과 같다.

```bash
jdeps --print-module-deps Hello.class
```

```
java.base
```

```bash
jlink --add-modules java.base --output myruntime
./myruntime/bin/java -cp . Hello
ls myruntime/bin
```

```
sum = 30
java  keytool
```

`myruntime`은 `java.base` 모듈과 실행에 필요한 구성 요소를 포함한다. `bin`에는 `java`, `keytool`이 있고 `javac`는 없다. 이 프로그램에 필요한 모듈만 담은 실행 환경을 구성한 것이다. 컨테이너 이미지의 크기를 줄이는 데도 활용할 수 있다.

JRE라는 묶음이 아예 사라진 것은 아니다. Eclipse Temurin은 JRE 배포를 중단했다가 사용자 요청으로 [Java 17부터 다시 JRE를 제공](https://adoptium.net/news/2021/12/eclipse-temurin-jres-are-back)하고 있고, Ubuntu 패키지 저장소에도 `openjdk-21-jre-headless` 같은 실행 전용 패키지가 있다. JRE가 가리키는 실행 환경의 구성은 그대로이고 배포 방식만 바뀌었다. Oracle이 버전마다 JRE를 따로 내놓은 것은 JDK 10까지다.

## javac 명령 없이 소스 파일 실행하기

JDK 11부터는 `javac` 없이 소스 파일을 `java` 명령에 바로 넘길 수 있다([JEP 330](https://openjdk.org/jeps/330)).

```bash
rm Hello.class
java Hello.java
test ! -f Hello.class && echo "No class file generated"
```

```
sum = 30
No class file generated
```

실행은 됐는데 디렉터리에 `Hello.class`가 없다. 컴파일 단계를 건너뛴 것처럼 보이지만 실제로는 `java` 런처가 내부에서 소스를 메모리에 컴파일하고 그 결과를 별도의 클래스 로더로 로딩해 실행한다. 바이트코드를 만들고 JVM이 실행하는 두 단계는 그대로이고, 그 결과를 파일로 남기지 않을 뿐이다.

JDK 11에서는 소스 파일 하나만 이렇게 실행할 수 있었다. JDK 22부터는 실행한 파일이 다른 소스 파일의 클래스를 참조하면 런처가 그 파일들도 찾아 메모리에서 함께 컴파일한다([JEP 458](https://openjdk.org/jeps/458)). 작은 실습이나 스크립트에는 편하지만, 외부 라이브러리를 쓰고 결과물을 배포해야 하는 프로젝트에서는 여전히 Gradle이나 Maven 같은 빌드 도구로 컴파일한다.

## 자주 헷갈리는 부분

`java` 명령에 class 파일 이름을 그대로 넘기면 실행되지 않는다.

```bash
java Hello.class
```

```
Error: Could not find or load main class Hello.class
Caused by: java.lang.ClassNotFoundException: Hello.class
```

`java`는 인자를 클래스 이름으로 해석하므로 `Hello.class`를 `class`라는 클래스가 `Hello` 패키지에 있는 것으로 받아들인다. 확장자 없이 `java Hello`로 실행해야 한다. 반대로 `.java` 확장자를 붙이면 앞에서 본 소스 파일 실행 모드가 된다.

`UnsupportedClassVersionError`는 JVM이 class 파일의 메이저 또는 마이너 버전을 지원하지 않을 때 발생한다. 로컬에서는 JDK 21로 빌드하고 서버에는 Java 17이 설치된 경우처럼 개발 환경과 실행 환경의 버전이 다를 때 자주 생긴다. `javac -version`과 `java -version`을 비교해 보고, 실행 환경을 올리거나 `--release`로 실행 환경 버전에 맞춰 컴파일한다.

"Java는 인터프리터 언어라서 느리다"는 말도 현재 JVM에는 맞지 않는다. HotSpot은 자주 실행되는 코드를 JIT 컴파일러로 기계어로 바꿀 수 있으므로 해당 코드의 해석 비용을 줄일 수 있다. 다만 시작 직후에는 클래스 로딩과 인터프리터 실행, JIT 컴파일이 함께 일어나서 짧게 실행되고 끝나는 프로그램에서는 시작 시간이 눈에 띌 수 있다.

## 참고 자료

- [The Java Virtual Machine Specification, Java SE 21: Chapter 1. Introduction](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-1.html)
- [The Java Virtual Machine Specification, Java SE 21: Chapter 4. The class File Format](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-4.html)
- [The Java Virtual Machine Specification, Java SE 21: Chapter 5. Loading, Linking, and Initializing](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-5.html)
- [The javac Command (JDK 21)](https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html)
- [Java Virtual Machine Technology Overview (JDK 21)](https://docs.oracle.com/en/java/javase/21/vm/java-virtual-machine-technology-overview.html)
- [JEP 330: Launch Single-File Source-Code Programs](https://openjdk.org/jeps/330)
- [JEP 458: Launch Multi-File Source-Code Programs](https://openjdk.org/jeps/458)
- [OpenJDK 이슈 JDK-8200132: JDK 11의 별도 JRE 이미지 제거](https://bugs.openjdk.org/browse/JDK-8200132)
- [Eclipse Temurin JREs are back! (Adoptium)](https://adoptium.net/news/2021/12/eclipse-temurin-jres-are-back)
- [JEP 220: Modular Run-Time Images](https://openjdk.org/jeps/220)
- [JEP 280: Indify String Concatenation](https://openjdk.org/jeps/280)